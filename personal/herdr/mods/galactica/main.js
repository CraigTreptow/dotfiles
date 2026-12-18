// Galactica CIC: a top console bar and a DRADIS scope for the "galactica" layout.
// props().role picks the part: "bar" or "dradis".
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, props, run, settings, theme, window } from "herdr";

const ASSET = "mods/galactica";

// Closer to the centre means more urgent: blocked agents are inside the inner ring.
const RANGE = { blocked: 0.28, working: 0.52, done: 0.72, idle: 0.88 };
const GLYPH = { blocked: "◆", working: "▲", done: "■", idle: "▲" };
const LABEL = { blocked: "BLOCKED", working: "WORKING", done: "DONE", idle: "IDLE" };

function hash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function condition(list) {
  if (list.some((a) => a.status === "blocked")) return 1;
  if (list.some((a) => a.status === "working")) return 2;
  return 3;
}

function shipTime() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export default class Galactica extends View {
  init(_props, cx) {
    this.size = { width: 0, height: 0 };
    this.clock = shipTime();
    if (props()?.role === "bar") {
      cx.timer.every(10000, (cx) => {
        if (window()?.visible === false) return;
        const now = shipTime();
        if (now !== this.clock) { this.clock = now; cx.notify(); }
      });
    }
  }

  render() {
    return props()?.role === "dradis" ? this.dradis() : this.bar();
  }

  bar() {
    const t = theme();
    const list = agents();
    const level = condition(list);
    const mac = window()?.platform === "macos";
    const badge = {
      1: (el) => el.bg(t.blocked).text_color(t.canvas).loop("opacity", { from: 0.55, to: 1, period: 900 }),
      2: (el) => el.border(1).border_color(t.accent).text_color(t.accent),
      3: (el) => el.border(1).border_color(t.border).text_color(t.dim),
    }[level];
    const words = { 1: "CONDITION ONE", 2: "CONDITION TWO", 3: "CONDITION THREE" }[level];
    const stat = (k, v, c) => h_flex().gap(6).items_center()
      .child(div().text_color(t.dim).child(k))
      .child(div().text_color(c ?? t.foreground).font_semibold().child(v));

    return h_flex().id("root").size_full().items_center().gap(18)
      .pl(mac ? 84 : 14).pr(14).bg(t.chrome).border_b(1).border_color(t.border)
      .text_size(11.5).text_color(t.muted)
      .child(h_flex().gap(8).items_center()
        .child(svg(`${ASSET}/plate.svg`).size(12).text_color(t.accent))
        .child(div().text_color(t.accent).font_semibold().child("BSG-75"))
        .child(div().text_color(t.dim).child("//"))
        .child(div().child("COMBAT INFORMATION CENTER")))
      .child(badge(div().px(10).py(3).font_semibold().child(words)))
      .child(div().flex_1())
      .child(stat("CONTACTS", String(list.length).padStart(2, "0")))
      .child(stat("SHIP TIME", this.clock, t.accent))
      .child(div().id("jump").px(10).py(3).border(1).border_color(t.input).text_color(t.accent)
        .hover((s) => s.bg(t.hover).border_color(t.accent))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => run("app.palette"))
        .child("PLOT JUMP"));
  }

  dradis() {
    const t = theme();
    const list = agents();
    const header = 30;
    const footer = 26;
    const side = Math.max(0, Math.min(this.size.width - 24, this.size.height - header - footer - 12));
    const r = side / 2;
    const count = (s) => list.filter((a) => a.status === s).length;

    // Golden-angle steps keep contacts apart; sorting by address keeps each one in place.
    const order = [...list].sort((a, b) => a.address.localeCompare(b.address, undefined, { numeric: true }));
    const contacts = order.map((a, i) => {
      const angle = ((hash(a.address) % 40) + i * 137.508) * (Math.PI / 180);
      const dist = (RANGE[a.status] ?? 0.88) * (r - 10);
      const x = r + dist * Math.cos(angle);
      const y = r + dist * Math.sin(angle);
      const color = t[a.status] ?? t.dim;
      return h_flex().id(`c-${a.address}`).absolute().left(x - 6).top(y - 8).gap(3).items_center()
        .transition("left", 600).transition("top", 600)
        .on_click(() => run("agent.focus", { terminal: a.address }))
        .child(div().text_size(11).text_color(color)
          .when(a.status === "blocked", (el) => el.loop("opacity", { from: 0.25, to: 1, period: 700 }))
          .child(GLYPH[a.status] ?? "▲"))
        .child(div().text_size(9).text_color(a.focused ? t.foreground : t.dim)
          .child((a.space_name || a.app || a.address).slice(0, 8).toUpperCase()));
    });

    const scope = div().relative().size(side)
      .child(svg(`${ASSET}/bezel.svg`).absolute().left(-6).top(-6).size(side + 12).text_color(t.input))
      .child(svg(`${ASSET}/rings.svg`).absolute().left(0).top(0).size(side).text_color(t.dim))
      .child(svg(`${ASSET}/sweep.svg`).absolute().left(0).top(0).size(side).text_color(t.accent).spin(4200))
      .child(div().absolute().left(r - 2).top(r - 2).size(4).bg(t.accent))
      .children(contacts);

    const tally = (s) => h_flex().gap(4).items_center()
      .child(div().text_color(t[s]).child(GLYPH[s]))
      .child(div().text_color(t.dim).child(`${LABEL[s]} ${count(s)}`));

    return v_flex().id("root").size_full().bg(t.canvas).border_b(1).border_color(t.border)
      .text_size(10.5).text_color(t.muted)
      .on_size_change((size, cx) => {
        // Sizes come in window px; layout lengths are zoom-independent.
        const zoom = Number(settings().zoom) || 1;
        this.size = { width: size.width / zoom, height: size.height / zoom };
        cx.notify();
      })
      .child(h_flex().h(header).px(12).items_center().justify_between()
        .child(div().text_color(t.accent).font_semibold().child("DRADIS"))
        .child(div().text_color(t.dim).child(`${String(list.length).padStart(2, "0")} CONTACTS`)))
      .child(h_flex().flex_1().justify_center().items_center().when(side > 40, (el) => el.child(scope)))
      .child(h_flex().h(footer).px(12).gap(10).items_center().justify_center().text_size(9.5)
        .children(["blocked", "working", "done", "idle"].map(tally)));
  }
}
