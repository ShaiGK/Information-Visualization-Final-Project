// View A: the test scorecard.
//
// One point per WebGPU test, drawn from data/views.json (via shared.loadData()).
//   x = how many distinct results the test gives across the configurations (more distinct results
//       = the test splits devices into more groups). Log scale, because the counts run from 1 to 128.
//   y = percent of configurations that give the same result on every visit (higher = more stable).
// Tests in the shaded top-right region are stable and good at splitting devices apart, so they
// are the ones worth writing up. The cutoffs for that region are our own judgment.
//
// The two baseline tests (WebGL renderer and FingerprintJS) are not tests we are evaluating, only
// things we compare against, so they get a different marker (hollow diamond).
//
// Interactions:
//   * Hover (or tab to) a point to see its exact values in a tooltip (details on demand, I4).
//   * Linking (I3) with live recalculation (I7): when devices are selected in another view, every
//     test is recomputed over only the selected configurations and the points move to their new
//     positions. A faint marker and a thin line show where each test sits for all configurations,
//     so the reader can see how the selection changes it. Clearing the selection moves them back.
//   * Click (or press Enter on) a point to focus that test (I10). The chart fires a "focus" event
//     that the details panel (js/details.js) uses to list which devices share each result.
//   * When nothing is selected, two annotations point out key findings (V7).
//
// The chart follows the same linking contract as the other views (see shared.link in shared.js):
//   chart.selected(ids) shows a selection made elsewhere, and chart.on("select", ...) is available,
//   although the scorecard itself never selects configurations (its points are tests).
//
// Follows the Reusable Chart pattern (https://bost.ocks.org/mike/chart/): scorecard() returns a
// closure with getter/setter methods and is drawn with d3.select(...).call(chart).

((() => {

  // Recompute one test's two measures over a list of configurations.
  //   distinct    = number of different result ids across every visit of those configurations
  //   stable      = percent of those configurations whose visits all gave the same result id
  // These match distinct_values and configs_stable_pct in views.json when given all configurations.
  function testStats(test, cfgs) {
    if (!cfgs.length) return null;
    const results = new Set();
    let stableCount = 0;
    cfgs.forEach(c => {
      const visits = c.results[test];
      visits.forEach(r => results.add(r));
      if (new Set(visits).size === 1) stableCount += 1;
    });
    return {
      distinct: results.size,
      stable: Math.round(1000 * stableCount / cfgs.length) / 10,
      stableCount,
      n: cfgs.length
    };
  }

  function scorecard() {
    // Fixed size so the view never changes size or moves while the user interacts with it.
    let width = 640;
    let height = 480;
    const margin = { top: 56, right: 28, bottom: 64, left: 72 };
    let xDomain = [0.8, 200];  // distinct results (log scale); starts below 1 so 1 is on the axis
    let yDomain = [0, 110];    // percent stable, with headroom above 100 so labels fit
    // A test is "worth writing up" when it clears both cutoffs (our judgment, shown in the chart).
    let thresholds = { distinct: 15, stable: 85 };
    let tests = [];            // test objects from views.json
    let configs = [];          // config objects from views.json
    let selected = null;       // Set of selected config ids, or null when nothing is selected
    let focused = null;        // id of the test the user clicked, or null
    let pointRadius = 7;
    let duration = 400;        // ms for the recalculation animation (well under the 1 s target)
    const dispatcher = d3.dispatch("select", "focus");

    // Redraw hook, set once the chart is drawn.
    let update = () => {};

    // Where each label sits relative to its point when all configurations are shown (dx, dy in
    // pixels). A few points are close together, so they get hand-placed labels to avoid overlap.
    // During a selection the points move, so labels go to the right and nearby labels are merged.
    let labelOffsets = {
      subnormal_mode:   { dx: -6,  dy: -11, anchor: "start" },
      compile_messages: { dx: 12,  dy: 4,   anchor: "start" },
      render_hash:      { dx: -12, dy: 4,   anchor: "end" },
      precision:        { dx: -6,  dy: 22,  anchor: "start" },
      fpjs_visitor:     { dx: -12, dy: 4,   anchor: "end" }
    };
    const defaultLabel = { dx: 12, dy: 4, anchor: "start" };

    const inRegion = s => s.distinct >= thresholds.distinct && s.stable >= thresholds.stable;

    function chart(selection) {
      selection.each(function () {
        // The container is the positioning parent for the tooltip.
        const container = d3.select(this).style("position", "relative");
        container.selectAll("*").remove();

        const innerW = width - margin.left - margin.right;
        const innerH = height - margin.top - margin.bottom;

        const x = d3.scaleLog().domain(xDomain).range([0, innerW]).clamp(true);
        const y = d3.scaleLinear().domain(yDomain).range([innerH, 0]);
        const xTicks = [1, 2, 5, 10, 20, 50, 100, 200];
        const yTicks = [0, 20, 40, 60, 80, 100];

        // One point per test, with its measures over all configurations (fixed) and over the
        // current selection (recomputed in update()).
        const points = tests.map(t => {
          const all = testStats(t.test, configs);
          return { test: t.test, label: t.label, baseline: t.baseline, all, cur: all };
        });

        const svg = container.append("svg")
          .attr("viewBox", `0 0 ${width} ${height}`)
          .attr("width", width)
          .attr("height", height)
          .style("max-width", "100%")
          .style("height", "auto")
          .style("display", "block")
          .style("font-family", "inherit");

        svg.append("rect").attr("class", "scorecard-bg")
          .attr("width", width).attr("height", height).attr("fill", shared.color("--color-surface"));

        // Title and a subtitle that also reports what the chart is computed over.
        svg.append("text").attr("class", "scorecard-title")
          .attr("x", margin.left).attr("y", 24)
          .attr("font-size", 17).attr("font-weight", 600).attr("fill", shared.color("--color-text"))
          .text("Test scorecard");
        const subtitle = svg.append("text").attr("class", "scorecard-subtitle")
          .attr("x", margin.left).attr("y", 44)
          .attr("font-size", 12.5);

        const g = svg.append("g")
          .attr("transform", `translate(${margin.left},${margin.top})`);

        // Light gridlines under everything else.
        const grid = g.append("g").attr("class", "grid");
        grid.selectAll("line.h").data(yTicks).join("line")
          .attr("class", "h")
          .attr("x1", 0).attr("x2", innerW)
          .attr("y1", d => y(d)).attr("y2", d => y(d))
          .attr("stroke", shared.color("--color-grid"));
        grid.selectAll("line.v").data(xTicks).join("line")
          .attr("class", "v")
          .attr("x1", d => x(d)).attr("x2", d => x(d))
          .attr("y1", 0).attr("y2", innerH)
          .attr("stroke", shared.color("--color-grid-minor"));

        // Shaded "worth writing up" region in the top right.
        const regionX = x(thresholds.distinct);
        const regionY = y(thresholds.stable);
        g.append("rect").attr("class", "worth-region")
          .attr("x", regionX).attr("y", 0)
          .attr("width", innerW - regionX).attr("height", regionY)
          .attr("fill", shared.color("--color-good")).attr("fill-opacity", 0.1)
          .attr("stroke", shared.color("--color-good")).attr("stroke-opacity", 0.5)
          .attr("stroke-dasharray", "5 4");
        g.append("text").attr("class", "worth-label")
          .attr("x", innerW - 8).attr("y", 16)
          .attr("text-anchor", "end")
          .attr("font-size", 12).attr("font-weight", 600).attr("fill", shared.color("--color-good-text"))
          .text("Worth writing up");

        // Axes.
        g.append("g").attr("class", "x-axis")
          .attr("transform", `translate(0,${innerH})`)
          .call(d3.axisBottom(x).tickValues(xTicks).tickFormat(d3.format("d")))
          .call(styleAxis);
        g.append("g").attr("class", "y-axis")
          .call(d3.axisLeft(y).tickValues(yTicks).tickFormat(d => d + "%"))
          .call(styleAxis);

        // Axis labels.
        svg.append("text").attr("class", "x-label")
          .attr("x", margin.left + innerW / 2).attr("y", height - 30)
          .attr("text-anchor", "middle").attr("font-size", 13).attr("fill", shared.color("--color-text"))
          .text("Distinct results across configurations (log scale; more = splits devices better)");
        svg.append("text").attr("class", "y-label")
          .attr("transform", `translate(18,${margin.top + innerH / 2}) rotate(-90)`)
          .attr("text-anchor", "middle").attr("font-size", 13).attr("fill", shared.color("--color-text"))
          .text("Configurations stable on every visit (%)");

        // Footnote that says how the shaded region is defined.
        svg.append("text").attr("class", "scorecard-footnote")
          .attr("x", margin.left).attr("y", height - 10)
          .attr("font-size", 11).attr("fill", shared.color("--color-text-muted"))
          .text(`Shaded region: at least ${thresholds.distinct} distinct results and at least ` +
                `${thresholds.stable}% of configurations stable (our cutoffs).`);

        // Legend for the marker types, tucked into the empty lower right of the plot.
        const legend = g.append("g").attr("class", "legend")
          .attr("transform", `translate(${innerW - 210},${innerH - 76})`);
        legend.append("rect").attr("x", -8).attr("y", -10).attr("width", 214).attr("height", 70)
          .attr("fill", shared.color("--color-surface")).attr("fill-opacity", 0.9).attr("stroke", shared.color("--color-legend-border"));
        legend.append("circle").attr("cx", 4).attr("cy", 4).attr("r", pointRadius - 1)
          .attr("fill", shared.color("--color-point")).attr("stroke", shared.color("--color-surface")).attr("stroke-width", 1.5);
        legend.append("text").attr("x", 20).attr("y", 8).attr("font-size", 12).attr("fill", shared.color("--color-text"))
          .text("A WebGPU test we evaluate");
        legend.append("path").attr("transform", "translate(4,26)")
          .attr("d", diamond()).attr("fill", shared.color("--color-surface")).attr("stroke", shared.color("--color-point")).attr("stroke-width", 2);
        legend.append("text").attr("x", 20).attr("y", 30).attr("font-size", 12).attr("fill", shared.color("--color-text"))
          .text("Baseline we compare against");
        legend.append("circle").attr("cx", 4).attr("cy", 48).attr("r", pointRadius - 2)
          .attr("fill", "none").attr("stroke", shared.color("--color-baseline")).attr("stroke-dasharray", "2 2");
        legend.append("text").attr("x", 20).attr("y", 52).attr("font-size", 12).attr("fill", shared.color("--color-text"))
          .text("All configurations (during a selection)");

        // Annotations of key findings (V7), shown only when all configurations are in view.
        const annotations = g.append("g").attr("class", "annotations")
          .style("pointer-events", "none");
        drawAnnotations(annotations, points, x, y);

        // Ghost markers and connectors: where each test sits for all configurations, shown only
        // during a selection so the reader can see how much the selection moved it.
        const ghosts = g.append("g").attr("class", "ghosts").style("pointer-events", "none");
        const ghostLines = ghosts.selectAll("line").data(points, d => d.test).join("line")
          .attr("stroke", shared.color("--color-baseline")).attr("stroke-width", 1).attr("stroke-dasharray", "3 3");
        const ghostMarks = ghosts.selectAll("circle").data(points, d => d.test).join("circle")
          .attr("r", pointRadius - 2)
          .attr("fill", "none").attr("stroke", shared.color("--color-baseline")).attr("stroke-dasharray", "2 2")
          .attr("cx", d => x(d.all.distinct)).attr("cy", d => y(d.all.stable));

        // Tooltip (details on demand). Positioned over the container, never changes layout.
        const tip = container.append("div").attr("class", "scorecard-tooltip")
          .attr("role", "tooltip")
          .style("position", "absolute")
          .style("pointer-events", "none")
          .style("display", "none")
          .style("max-width", "250px")
          .style("padding", "8px 10px")
          .style("background", shared.color("--color-tooltip-bg"))
          .style("border", "1px solid " + shared.color("--color-axis-line"))
          .style("border-radius", "4px")
          .style("box-shadow", "0 2px 6px " + shared.color("--color-tooltip-shadow"))
          .style("font-size", "13px")
          .style("line-height", "1.35")
          .style("color", shared.color("--color-text"))
          .style("z-index", 10);

        function tooltipHtml(d) {
          const s = d.cur;
          const scope = s === d.all
            ? `all ${s.n} configurations`
            : `the ${s.n} selected configuration${s.n === 1 ? "" : "s"}`;
          const verdict = d.baseline
            ? "Baseline for comparison, not one of our tests."
            : (inRegion(s) ? "In the worth-writing-up region." : "Outside the worth-writing-up region.");
          let html = `<strong>${d.label}</strong><br>` +
            `Within ${scope}:<br>` +
            `Distinct results: <strong>${s.distinct}</strong><br>` +
            `Stable on every visit: <strong>${s.stable}%</strong> (${s.stableCount} of ${s.n})<br>`;
          if (s !== d.all) {
            html += `<span style="color:${shared.color("--color-text-secondary")}">All configurations: ${d.all.distinct} results, ` +
              `${d.all.stable}% stable</span><br>`;
          }
          html += `<em>${verdict}</em><br><span style="color:${shared.color("--color-text-secondary")}">Click to list devices by result.</span>`;
          return html;
        }

        // Place the tooltip near (px, py) in container pixels, flipping to stay inside the view.
        function showTip(d, px, py) {
          tip.html(tooltipHtml(d)).style("display", "block");
          const tipW = tip.node().offsetWidth;
          const tipH = tip.node().offsetHeight;
          const cw = container.node().clientWidth;
          let left = px + 14;
          let top = py + 14;
          if (left + tipW > cw) left = px - tipW - 14;
          if (left < 0) left = 0;
          if (top + tipH > height) top = py - tipH - 14;
          if (top < 0) top = 0;
          tip.style("left", left + "px").style("top", top + "px");
        }

        // Points and their labels.
        const pts = g.append("g").attr("class", "points")
          .selectAll("g.point")
          .data(points, d => d.test)
          .join("g")
          .attr("class", d => "point" + (d.baseline ? " baseline" : ""))
          .attr("tabindex", 0)
          .attr("role", "button")
          .style("cursor", "pointer")
          .style("outline", "none");

        // Ring around the focused (clicked) test.
        pts.append("circle").attr("class", "focus-ring")
          .attr("r", pointRadius + 5)
          .attr("fill", "none").attr("stroke", shared.color("--color-good-text")).attr("stroke-width", 2.5);

        // Ours are filled circles, baselines are hollow diamonds.
        pts.filter(d => !d.baseline).append("circle").attr("class", "mark")
          .attr("r", pointRadius)
          .attr("fill", shared.color("--color-point")).attr("fill-opacity", 0.85);
        pts.filter(d => d.baseline).append("path").attr("class", "mark")
          .attr("d", diamond())
          .attr("fill", shared.color("--color-surface"));

        // Bigger invisible target so the points are easy to hover and click.
        pts.append("circle").attr("class", "hit").attr("r", 14).attr("fill", "transparent");

        const labels = pts.append("text").attr("class", "point-label")
          .attr("font-size", 12).attr("fill", shared.color("--color-text"))
          .style("pointer-events", "none");

        let hovered = null;
        function restyleMarks() {
          pts.select(".mark")
            .attr("stroke", d => d === hovered ? shared.color("--color-hover") : (d.baseline ? shared.color("--color-point") : shared.color("--color-surface")))
            .attr("stroke-width", d => d === hovered ? 3 : (d.baseline ? 2 : 1.5));
          pts.select(".focus-ring").style("display", d => d.test === focused ? null : "none");
          pts.attr("aria-pressed", d => d.test === focused ? "true" : "false");
        }

        function toggleFocus(d) {
          focused = focused === d.test ? null : d.test;
          restyleMarks();
          dispatcher.call("focus", null, focused ? tests.find(t => t.test === focused) : null);
        }

        pts
          .on("mouseenter", function (event, d) {
            hovered = d;
            restyleMarks();
            const [px, py] = d3.pointer(event, container.node());
            showTip(d, px, py);
          })
          .on("mousemove", function (event, d) {
            const [px, py] = d3.pointer(event, container.node());
            showTip(d, px, py);
          })
          .on("mouseleave", function () {
            hovered = null;
            restyleMarks();
            tip.style("display", "none");
          })
          .on("click", (event, d) => toggleFocus(d))
          // Keyboard users can tab to a point to see the same details, and press Enter to focus it.
          .on("focus", function (event, d) {
            hovered = d;
            restyleMarks();
            showTip(d, margin.left + x(d.cur.distinct), margin.top + y(d.cur.stable));
          })
          .on("blur", function () {
            hovered = null;
            restyleMarks();
            tip.style("display", "none");
          })
          .on("keydown", (event, d) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              toggleFocus(d);
            }
          });

        // Place labels. With all configurations, use the hand-placed offsets. During a selection
        // the points can land on top of each other (for example many tests at 1 result and 100%
        // stable), so points closer than a few pixels share one merged label.
        function placeLabels(useOffsets) {
          const shown = new Map();   // test id -> label text, for the point that carries the label
          if (useOffsets) {
            points.forEach(d => shown.set(d.test, d.label));
          } else {
            const placed = new Set();
            points
              .slice()
              .sort((a, b) => x(a.cur.distinct) - x(b.cur.distinct) || y(a.cur.stable) - y(b.cur.stable))
              .forEach(d => {
                if (placed.has(d.test)) return;
                const px = x(d.cur.distinct);
                const py = y(d.cur.stable);
                const cluster = points.filter(o => !placed.has(o.test) &&
                  Math.hypot(x(o.cur.distinct) - px, y(o.cur.stable) - py) < 9);
                cluster.forEach(o => placed.add(o.test));
                const names = cluster.map(o => o.label);
                shown.set(d.test, names.length <= 2 ? names.join(", ")
                  : `${names.slice(0, 2).join(", ")} +${names.length - 2} more`);
              });
          }
          labels.text(d => shown.get(d.test) || "");

          if (useOffsets) {
            labels.each(function (d) {
              const o = labelOffsets[d.test] || defaultLabel;
              d3.select(this).attr("x", o.dx).attr("y", o.dy).attr("text-anchor", o.anchor);
            });
            return;
          }

          // During a selection, place each label greedily at the first candidate position that
          // does not overlap a point, another label, the legend or the plot edges.
          const candidates = [
            { dx: 12, dy: 4, anchor: "start" }, { dx: -12, dy: 4, anchor: "end" },
            { dx: -6, dy: -11, anchor: "start" }, { dx: -6, dy: 22, anchor: "start" },
            { dx: -6, dy: -25, anchor: "start" }, { dx: -6, dy: 36, anchor: "start" },
            { dx: -6, dy: 50, anchor: "start" }, { dx: -6, dy: -39, anchor: "start" }
          ];
          const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
          // Obstacles: every point's marker and the legend box.
          const taken = points.map(o => {
            const px = x(o.cur.distinct);
            const py = y(o.cur.stable);
            return { x0: px - 8, x1: px + 8, y0: py - 8, y1: py + 8 };
          });
          taken.push({ x0: innerW - 218, x1: innerW, y0: innerH - 86, y1: innerH - 16 });

          // Place from left to right. (An array sort, not selection.sort, which would move the
          // label elements in the DOM.)
          labels.filter(d => shown.has(d.test)).nodes()
            .sort((a, b) => x(d3.select(a).datum().cur.distinct) - x(d3.select(b).datum().cur.distinct))
            .forEach(function (node) {
              place.call(node, d3.select(node).datum());
            });

          function place(d) {
              const w = this.getComputedTextLength();
              const px = x(d.cur.distinct);
              const py = y(d.cur.stable);
              const boxFor = o => {
                const x0 = o.anchor === "start" ? px + o.dx : px + o.dx - w;
                return { x0, x1: x0 + w, y0: py + o.dy - 10, y1: py + o.dy + 3 };
              };
              const fits = b => b.x0 >= -4 && b.x1 <= innerW + 24 && b.y0 >= -10 && b.y1 <= innerH &&
                !taken.some(t => overlaps(b, t));
              const choice = candidates.find(o => fits(boxFor(o))) || candidates[0];
              taken.push(boxFor(choice));
              d3.select(this).attr("x", choice.dx).attr("y", choice.dy).attr("text-anchor", choice.anchor);
          }
        }

        update = function (animate) {
          const subset = selected ? configs.filter(c => selected.has(c.config)) : configs;
          const active = !!selected && subset.length > 0;

          points.forEach(d => { d.cur = active ? testStats(d.test, subset) : d.all; });

          if (active) {
            subtitle.attr("fill", shared.color("--color-good-text")).attr("font-weight", 600)
              .text(`Recomputed for the ${subset.length} selected configuration${subset.length === 1 ? "" : "s"} ` +
                    `(dashed circles: all ${configs.length}). Esc clears.`);
          } else if (selected) {
            subtitle.attr("fill", shared.color("--color-warning")).attr("font-weight", 400)
              .text(`The selection has no configurations, so all ${configs.length} are shown.`);
          } else {
            subtitle.attr("fill", shared.color("--color-text-secondary")).attr("font-weight", 400)
              .text("Each point is one WebGPU test. Top right = stable and good at telling devices apart.");
          }

          const t = d3.transition().duration(animate ? duration : 0);

          pts.transition(t)
            .attr("transform", d => `translate(${x(d.cur.distinct)},${y(d.cur.stable)})`);
          pts.attr("aria-label", d => `${d.label}: ${d.cur.distinct} distinct results, ` +
            `${d.cur.stable}% stable. Press Enter to list devices by result.`);

          ghostMarks.transition(t).style("opacity", active ? 1 : 0);
          ghostLines.transition(t)
            .style("opacity", active ? 1 : 0)
            .attr("x1", d => x(d.all.distinct)).attr("y1", d => y(d.all.stable))
            .attr("x2", d => x(d.cur.distinct)).attr("y2", d => y(d.cur.stable));

          annotations.transition(t).style("opacity", active ? 0 : 1);

          placeLabels(!active);
          restyleMarks();
          tip.style("display", "none");
        };

        update(false);
      });
    }

    // Two callouts on key findings, placed for the all-configurations layout. The numbers come
    // from the data, so they stay correct if views.json is rebuilt.
    function drawAnnotations(group, points, x, y) {
      const byId = Object.fromEntries(points.map(d => [d.test, d]));
      const style = sel => sel.attr("font-size", 11.5).attr("fill", shared.color("--color-annotation")).attr("font-style", "italic");

      // FingerprintJS: the existing tool is far less stable than our tests.
      const fp = byId.fpjs_visitor;
      if (fp) {
        const px = x(fp.all.distinct);
        const py = y(fp.all.stable);
        const changed = fp.all.n - fp.all.stableCount;
        group.append("line")
          .attr("x1", px - 10).attr("y1", py - 10).attr("x2", px - 40).attr("y2", py - 30)
          .attr("stroke", shared.color("--color-annotation-line"));
        const text = group.append("text").attr("text-anchor", "end")
          .attr("x", px - 44).attr("y", py - 44).call(style);
        text.append("tspan").text("FingerprintJS gives a new ID between visits");
        text.append("tspan").attr("x", px - 44).attr("dy", 14)
          .text(`on ${changed} of ${fp.all.n} configurations.`);
      }

      // Subnormal mode and compile messages: perfectly stable but barely split devices.
      const a = byId.subnormal_mode;
      const b = byId.compile_messages;
      if (a && b) {
        const midX = (x(a.all.distinct) + x(b.all.distinct)) / 2;
        const topY = Math.max(y(a.all.stable), y(b.all.stable)) + 9;
        const textY = y(75);
        group.append("line")
          .attr("x1", midX).attr("y1", topY).attr("x2", midX).attr("y2", textY - 13)
          .attr("stroke", shared.color("--color-annotation-line"));
        const text = group.append("text").attr("x", 10).attr("y", textY).call(style);
        text.append("tspan").text(`Always stable, but only ${a.all.distinct} or ${b.all.distinct} results,`);
        text.append("tspan").attr("x", 10).attr("dy", 14).text("so they barely split devices apart.");
      }
    }

    // Diamond path centered on (0, 0), sized to match the circles.
    function diamond() {
      return d3.symbol(d3.symbolDiamond, 190)();
    }

    function styleAxis(axisGroup) {
      axisGroup.selectAll("text").attr("font-size", 12).attr("fill", shared.color("--color-axis-text"));
      axisGroup.selectAll("path, line").attr("stroke", shared.color("--color-axis-line"));
    }

    chart.width = function (_) {
      return arguments.length ? (width = +_, chart) : width;
    };
    chart.height = function (_) {
      return arguments.length ? (height = +_, chart) : height;
    };
    chart.xDomain = function (_) {
      return arguments.length ? (xDomain = _, chart) : xDomain;
    };
    chart.yDomain = function (_) {
      return arguments.length ? (yDomain = _, chart) : yDomain;
    };
    chart.thresholds = function (_) {
      return arguments.length ? (thresholds = _, chart) : thresholds;
    };
    chart.labelOffsets = function (_) {
      return arguments.length ? (labelOffsets = _, chart) : labelOffsets;
    };
    chart.duration = function (_) {
      return arguments.length ? (duration = +_, chart) : duration;
    };
    // The tests and configs arrays from views.json.
    chart.tests = function (_) {
      return arguments.length ? (tests = _, chart) : tests;
    };
    chart.configs = function (_) {
      return arguments.length ? (configs = _, chart) : configs;
    };
    // Show a selection made in another view (array of config ids, or null to clear). The scorecard
    // recomputes every test for just those configurations.
    chart.selected = function (_) {
      if (!arguments.length) return selected ? [...selected] : null;
      selected = _ ? new Set(_) : null;
      update(true);
      return chart;
    };
    // The focused (clicked) test id, or null. Setting it does not fire the "focus" event.
    chart.focused = function (_) {
      if (!arguments.length) return focused;
      focused = _ || null;
      update(false);
      return chart;
    };
    // chart.on("focus", test => ...) fires when the user clicks a point (test object, or null when
    // the point is clicked again). chart.on("select", ...) exists for shared.link().
    chart.on = function () {
      const value = dispatcher.on.apply(dispatcher, arguments);
      return value === dispatcher ? chart : value;
    };

    return chart;
  }

  // Draw into #scorecard with the real data once it has loaded.
  const target = d3.select("#scorecard");
  if (!target.empty()) {
    shared.loadData().then(data => {
      const chart = scorecard().tests(data.tests).configs(data.configs);
      target.call(chart);

      // Link to the other views through the shared selection event (I1, I3).
      shared.link("scorecard", chart);
      window.scorecardChart = chart;
    }).catch(err => {
      // Most likely cause: the page was opened as a file instead of through a local web server.
      console.error("Scorecard could not load data/views.json", err);
      target.append("p")
        .style("color", shared.color("--color-error"))
        .text("The scorecard could not load its data. Serve the page with a local web server " +
              "(for example python3 -m http.server 8000) and reload.");
    });
  }

  // Exposed so other code can build a scorecard and reuse the statistics.
  window.scorecard = scorecard;
  window.scorecard.testStats = testStats;

})());
