#!/usr/bin/env ruby
# frozen_string_literal: true

# Turns a RubyCritic report.json into a ranked Markdown summary.
# Usage: summarize.rb REPORT_JSON [--top N] [--details N] [--all-smells]
require "json"
require "optparse"

# Orders analysed modules worst-first and filters out low-signal smells.
class Offenders
  NOISE = %w[IrresponsibleModule].freeze

  def initialize(modules, all_smells:)
    @modules = modules
    @all_smells = all_smells
  end

  def ranked
    @modules.sort_by { |mod| [-mod["rating"].ord, -mod["cost"], -mod["complexity"]] }
  end

  def smells(mod)
    mod["smells"].reject { |smell| !@all_smells && NOISE.include?(smell["type"]) }
  end
end

# Renders the header, worst-offender table and per-file smell details.
class Summary
  TABLE_HEAD = <<~MD.chomp
    ## Worst offenders

    | # | Rating | File | Cost | Complexity | Churn | Duplication | Smells |
    |---|---|---|---|---|---|---|---|
  MD

  def initialize(data, offenders, options)
    @data = data
    @offenders = offenders
    @options = options
  end

  def to_s
    [header, table, details].join("\n\n")
  end

  private

  def top = @offenders.ranked.first(@options[:top])

  def header
    mods = @data["analysed_modules"]
    "# RubyCritic summary\n\nScore: **#{@data["score"]}** / 100 · #{mods.size} files · #{rating_counts(mods)}"
  end

  def rating_counts(mods)
    tally = mods.map { |mod| mod["rating"] }.tally
    %w[A B C D F].map { |rating| "#{rating}:#{tally.fetch(rating, 0)}" }.join(" ")
  end

  def table
    rows = top.each_with_index.map { |mod, index| row(mod, index + 1) }
    ([TABLE_HEAD] + rows).join("\n")
  end

  def row(mod, rank)
    cells = [rank, mod["rating"], "`#{mod["path"]}`", mod["cost"].round(2),
      mod["complexity"].round(1), mod["churn"], mod["duplication"], smell_tally(mod)]
    "| #{cells.join(" | ")} |"
  end

  def smell_tally(mod)
    counts = @offenders.smells(mod).map { |smell| smell["type"] }.tally
    counts.map { |type, count| (count > 1) ? "#{type}×#{count}" : type }.join(", ")
  end

  def details
    sections = top.first(@options[:details]).map { |mod| detail(mod) }
    (["## Smell details"] + sections).join("\n\n")
  end

  def detail(mod)
    lines = @offenders.smells(mod).map { |smell| smell_line(smell, mod["path"]) }
    lines = ["- (no smells beyond filtered noise)"] if lines.empty?
    "### `#{mod["path"]}` (#{mod["rating"]})\n\n#{lines.join("\n")}"
  end

  def smell_line(smell, path)
    where = smell["locations"].map { |loc| location(loc, path) }.uniq.join(", ")
    "- #{where} **#{smell["type"]}**: #{smell["context"]} #{smell["message"]}"
  end

  def location(loc, path)
    (loc["path"] == path) ? "L#{loc["line"]}" : "#{loc["path"]}:L#{loc["line"]}"
  end
end

options = {top: 10, details: 5, all_smells: false}
OptionParser.new do |opts|
  opts.on("--top N", Integer) { |value| options[:top] = value }
  opts.on("--details N", Integer) { |value| options[:details] = value }
  opts.on("--all-smells") { options[:all_smells] = true }
end.parse!

data = JSON.parse(File.read(ARGV.fetch(0)))
puts Summary.new(data, Offenders.new(data["analysed_modules"], all_smells: options[:all_smells]), options)
