---
name: craig-code-quality
description: Ruby/Rails code-quality review with RubyCritic (Reek, Flay, Flog, churn). Reports a project's score and worst offenders, ranked and explained, opens the HTML report, and on request refactors the offenses the user picks on a new branch and opens a GitLab MR or GitHub PR for them to approve. Covers a whole project or only the Ruby files changed on the current branch. Use whenever the user asks for a code-quality check, code smells, a RubyCritic or Reek or Flog report, "worst files", tech debt, refactoring candidates, or "how healthy is this codebase", or wants a quality check of their branch or MR/PR before review, in any Ruby or Rails project, even if they don't name RubyCritic.
---

# craig-code-quality

Run RubyCritic on a Ruby project, explain the worst offenses in plain terms, and offer to fix the ones the user picks in a single MR/PR that they approve.

The user's preferences behind the design: RubyCritic is a **global gem** (never add it to a project's Gemfile), the user **chooses** which offenses get fixed, **one** branch and MR/PR carries all chosen fixes, and the HTML report opens in the browser alongside a terminal summary.

## 1. Pick the mode and project

- **Full project** (default): "check the quality of projects", "show me the RubyCritic report".
- **Changed files**: "check my branch", "quality of what I changed", "before I open the MR". Compares the current branch with the default branch (`origin/HEAD`, else `origin/main`), using the merge-base.

The project is the current repo, or the one named. The user's projects live in `~/workspace/<name>`.

Decide whether this is **report only** or **report and fix**. "Show me the report", "how's the quality" and "just run it" mean report only. "Fix", "clean up", "refactor the worst" and "open an MR" mean report and fix.

## 2. Run the analysis

```bash
~/.claude/skills/craig-code-quality/scripts/critic.sh <full|changed> <project_dir> [--top N] [--details N] [--all-smells]
```

The script does the following:
- It analyses `app/` and `lib/` (or the whole repo if neither exists). In changed mode it analyses the changed `.rb`/`.rake` files outside `spec/ test/ db/ config/ vendor/`.
- It writes reports outside the repo (`$TMPDIR/rubycritic/<project>-<mode>/`), so the working tree stays clean.
- It prints a Markdown summary with the score, rating counts, a worst-offender table (ranked by rating, then cost, then complexity) and per-line smell details for the top files.
- It hides `IrresponsibleModule` (a missing class comment) by default. It is mostly noise, and fixing it by adding boilerplate comments improves nothing; `--all-smells` shows it.

Exit 2 means rubycritic is missing. Tell the user to run `gem install rubycritic`, or install it if they agree. Exit 3 in changed mode means no application Ruby files changed; say so and stop.

Then open the HTML report: `open <HTML report path>`.

## 3. Present the report

Show the score and the worst-offender table as printed. Then, for the top 3–5 files, **read the actual code** at the flagged lines before you say anything about it. The smell names are hints, not diagnoses. For each file give:

- **What's wrong**, in one or two sentences of plain English tied to the code (e.g. "`call` mixes the round loop, logging and loot rolling, so it's hard to test damage on its own"), not a list of smell names.
- **Suggested fix**: the concrete refactor (extract a value object, replace the conditional with a lookup hash, move the method to the class it envies, etc.), and how big the change is (small, medium or large).

Ranking guidance: high complexity and churn together are the best payoff, because the code is both hard and often touched. Next come real duplication, long or multi-purpose methods (TooManyStatements, also a Metz rule 2 breach), FeatureEnvy and large classes. Variable names (`e`, `r`, `i`) are cheap fixes, so bundle them with other work on the same file but don't lead with them.

**Report only:** stop here. End with one line offering to fix the top items in an MR/PR.

## 4. Let the user choose fixes

Use AskUserQuestion with `multiSelect: true`, one option per candidate (up to 4, the most worthwhile). Label each with the file and fix (e.g. "combat_resolver: split #call"), and give the size and payoff in the description. The user can add others via "Other". Fix only what they pick.

## 5. Make the fixes on one branch

**Preconditions.** Run `git status --porcelain`. If the tree isn't clean, stop and ask how to proceed (stash or commit first). Never stash or discard the user's work yourself.

**Branch.**
- Full mode: `git fetch origin`, then `git switch -c quality/<yyyy-mm-dd>-<short-slug> origin/<default>`. The MR/PR targets the default branch.
- Changed mode: branch from the current branch (`git switch -c quality/<current-branch>`). The MR/PR targets the current branch, so the fixes stack on top of the user's work and can be reviewed separately.

**Refactor.** These are behaviour-preserving refactors, so the existing tests are the safety net:
1. Before changing anything, run the tests that cover the file (or the whole suite) and confirm they're green. If they're already failing, tell the user and stop.
2. If the code you're about to restructure has no test covering its behaviour, write a characterisation test first (following `~/.claude/RUBY_RAILS_STYLE.md`: test the public interface, not private methods).
3. Make the change. Follow `~/.claude/RUBY_RAILS_STYLE.md` (Metz limits: classes ≤100 lines, methods ≤5 lines, ≤4 params) and the project's conventions. Put new objects in domain namespaces such as `app/services/<domain>/`.
4. Don't silence smells. Don't add `:reek:` comments, boilerplate class comments, or rubocop disables to raise the score, because the user wants better code, not a better number.

**Verify.** All of these must pass before anything is pushed:
- The full test suite: `bundle exec rspec` if `spec/` exists, else `bin/rails test` (`bundle exec rake test` for non-Rails).
- `bundle exec standardrb <changed files>` (or `standardrb` if it isn't in the bundle).
- Re-run `critic.sh` on the same mode, or `rubycritic -f json --no-browser -p $TMPDIR/rubycritic/after <touched files>`, to get before/after ratings and smell counts for the touched files. If a fix made a file's rating worse, rethink the fix.

## 6. Open the MR/PR

Commit with a descriptive message (one commit per offense is nicest to review) ending with the attribution line from the session's instructions. Then push and open the MR/PR, choosing the tool from the `origin` URL:

- `gitlab.com` → `glab mr create --source-branch <branch> --target-branch <target> --title "<title>" --description "<body>" --push --yes`
- `github.com` → `git push -u origin <branch>` then `gh pr create --base <target> --head <branch> --title "<title>" --body "<body>"`

Title: `Code quality: <short summary>`. Body:

```markdown
## RubyCritic fixes

| File | Before | After | Change |
|---|---|---|---|
| `app/services/x.rb` | C (cost 7.36) | B (cost 2.10) | Split `#call` into ... |

Overall score (analysed scope): 91.05 → 92.40

## What changed and why
- **`x.rb`**: <problem in plain terms> → <refactor>

## Verification
- Tests: <command> (<N> examples, 0 failures)
- standardrb: clean
```

End the body with the PR attribution line if the session's instructions give one. Never merge, approve or auto-merge it. The user approves it. Report the MR/PR URL and the before/after table in your final message.
