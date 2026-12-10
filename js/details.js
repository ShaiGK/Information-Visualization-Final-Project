// Details panel (V5) and test groups (I10), drawn into #details next to the three views.
//
// The panel has two parts:
//   * Test groups (I10): after the user clicks a point in the scorecard, the panel lists which
//     configurations share each result of that test, largest group first. Each group has a button
//     that selects its configurations in every view, so the user can ask "within these devices,
//     which tests still tell them apart?" and watch the scorecard recompute.
//   * Selected configurations (V5): every configuration in the current shared selection, with its
//     device, browser, GPU and median dispatch time, sorted by operating system and then time.
//
// The panel only talks to the other views through the shared selection event (js/shared.js) and
// the scorecard's "focus" event, like every other view. Its box has a fixed place on the page and
// scrolls inside, so nothing else moves when its content changes.

((() => {

  const target = d3.select("#details");
  if (target.empty()) return;

  const fmtMs = v => (v === 0 ? "0" : v < 1 ? d3.format(".2f")(v) : v < 10 ? d3.format(".1f")(v) : d3.format(".0f")(v));
  const median = c => c.q[50];

  shared.loadData().then(data => {
    const configs = data.configs;
    const byId = new Map(configs.map(c => [c.config, c]));
    const osRank = new Map(shared.OS_ORDER.map((os, i) => [os, i]));
    const sortConfigs = list => list.slice().sort((a, b) =>
      d3.ascending(osRank.get(a.os) ?? 99, osRank.get(b.os) ?? 99) || d3.ascending(median(a), median(b)));

    // Some configurations share a device and browser name, so their names get what tells them apart:
    //   * the desktop VMs were run with three browser versions (the last part of the config id,
    //     e.g. win11_chrome_152 is Chrome 152),
    //   * two phones were run in both sweeps (20 visits and 5 visits),
    //   * the iPhone 15 was run on two iOS versions (ios_iphone15_26 and ios_iphone15_27beta).
    const baseName = c => `${c.device}, ${c.browser}`;
    const sameName = d3.group(configs, baseName);
    const nameOf = c => {
      const twins = sameName.get(baseName(c));
      if (twins.length === 1) return baseName(c);
      if (new Set(twins.map(t => t.visits)).size === twins.length) return `${baseName(c)} (${c.visits} visits)`;
      const version = c.config.split("_").pop();
      return c.sweep === "desktop"
        ? `${c.device}, ${c.browser} ${version}`
        : `${baseName(c)} (${c.os} ${version})`;
    };

    let focusedTest = null;   // test object from views.json, or null

    const testSection = target.append("section").attr("class", "details-section details-test");
    const selSection = target.append("section").attr("class", "details-section details-selection");

    // The configurations the panel is currently about: the selection if there is one, else all.
    function currentSubset() {
      const ids = shared.selected();
      if (!ids || !ids.length) return { list: configs, scoped: false };
      return { list: ids.map(id => byId.get(id)).filter(Boolean), scoped: true };
    }

    // One small colored dot per configuration, in the shared OS colors.
    function dot(sel) {
      sel.append("span").attr("class", "details-dot")
        .style("background", c => shared.osColor(c.os))
        .attr("title", c => c.os);
    }

    // --- Test groups (I10) -------------------------------------------------------------------
    function renderTest() {
      testSection.selectAll("*").remove();
      testSection.style("display", focusedTest ? null : "none");
      if (!focusedTest) return;

      const { list, scoped } = currentSubset();
      const test = focusedTest.test;

      // Group each configuration by its most common result. A configuration whose visits disagree
      // is still placed in one group, and marked as varying.
      const rows = list.map(c => {
        const counts = d3.rollup(c.results[test], v => v.length, r => r);
        const mode = d3.greatest(counts, ([, n]) => n)[0];
        return { c, mode, varies: counts.size > 1 };
      });
      const groups = d3.groups(rows, r => r.mode)
        .map(([mode, members]) => ({ mode, members: members.sort((a, b) =>
          d3.ascending(osRank.get(a.c.os) ?? 99, osRank.get(b.c.os) ?? 99) ||
          d3.ascending(a.c.device, b.c.device)) }))
        .sort((a, b) => d3.descending(a.members.length, b.members.length));
      const varying = rows.filter(r => r.varies).length;

      const head = testSection.append("div").attr("class", "details-head");
      head.append("h3").text(focusedTest.label);
      head.append("button").attr("type", "button").attr("class", "details-close")
        .attr("aria-label", "Close test groups")
        .text("×")
        .on("click", () => {
          focusedTest = null;
          if (window.scorecardChart) window.scorecardChart.focused(null);
          renderTest();
        });

      testSection.append("p").attr("class", "details-summary")
        .text(`${groups.length} group${groups.length === 1 ? "" : "s"} of matching results across ` +
              (scoped ? `the ${list.length} selected configurations. ` : `all ${list.length} configurations. `) +
              (varying ? `${varying} configuration${varying === 1 ? "" : "s"} changed result between visits (marked ~).`
                       : "Every configuration gave the same result on every visit."));
      if (focusedTest.baseline) {
        testSection.append("p").attr("class", "details-note")
          .text("This is a baseline we compare against, not one of our WebGPU tests.");
      }

      const group = testSection.selectAll("div.details-group").data(groups).join("div")
        .attr("class", "details-group");
      const gHead = group.append("div").attr("class", "details-group-head");
      gHead.append("span").attr("class", "details-group-title")
        .text((d, i) => `Group ${i + 1}: ${d.members.length} configuration${d.members.length === 1 ? "" : "s"}`);
      gHead.append("button").attr("type", "button").attr("class", "details-button")
        .attr("title", "Select these configurations in every view")
        .text("Select")
        .on("click", (event, d) => shared.select(d.members.map(m => m.c.config), "details"));

      const item = group.append("ul").attr("class", "details-chips")
        .selectAll("li").data(d => d.members).join("li");
      item.append("span").attr("class", "details-dot")
        .style("background", m => shared.osColor(m.c.os))
        .attr("title", m => m.c.os);
      item.append("span")
        .text(m => `${nameOf(m.c)}${m.varies ? " ~" : ""}`)
        .attr("title", m => m.varies ? "This configuration gave more than one result across its visits" : null);
    }

    // --- Selected configurations (V5) ---------------------------------------------------------
    function renderSelection() {
      selSection.selectAll("*").remove();
      const ids = shared.selected();

      const head = selSection.append("div").attr("class", "details-head");
      head.append("h3").text("Selected configurations");

      if (!ids) {
        selSection.append("p").attr("class", "details-summary")
          .text("Nothing is selected yet.");
        const tips = selSection.append("ul").attr("class", "details-hints");
        tips.append("li").text("Drag across the timing chart (B), click a box (C) or click an operating system in the legend to select devices.");
        tips.append("li").text("Click a point in the scorecard (A) to see which devices share each result of that test.");
        tips.append("li").text("Press Esc to clear a selection.");
        return;
      }

      head.append("button").attr("type", "button").attr("class", "details-button")
        .text("Clear")
        .attr("title", "Clear the selection in every view (Esc)")
        .on("click", () => shared.select(null, "details"));

      const list = sortConfigs(ids.map(id => byId.get(id)).filter(Boolean));
      if (!list.length) {
        selSection.append("p").attr("class", "details-summary")
          .text("The selection is empty. Try a wider range or another group.");
        return;
      }

      selSection.append("p").attr("class", "details-summary")
        .text(`${list.length} of ${configs.length} configurations, median GPU time of ` +
              `${fmtMs(d3.median(list, median))} ms across them.`);

      const table = selSection.append("table").attr("class", "details-table");
      const thead = table.append("thead").append("tr");
      ["Device", "GPU", "Median"].forEach(h => thead.append("th").text(h));
      const tr = table.append("tbody").selectAll("tr").data(list).join("tr");
      const first = tr.append("td");
      first.call(dot);
      first.append("span").text(c => nameOf(c));
      tr.append("td").attr("class", "details-gpu").text(c => c.gpu);
      tr.append("td").attr("class", "details-num").text(c => `${fmtMs(median(c))} ms`);
    }

    // Re-render when the selection changes anywhere on the page.
    shared.onSelect("details", () => {
      renderSelection();
      renderTest();
    });

    // Show test groups when a scorecard point is clicked (I10). The scorecard registers its chart
    // on the same data promise before this file does, so it exists by the time this runs.
    if (window.scorecardChart) {
      window.scorecardChart.on("focus.details", test => {
        focusedTest = test;
        renderTest();
      });
    }

    renderTest();
    renderSelection();
  }).catch(err => {
    console.error("Details panel could not load data/views.json", err);
    target.append("p").style("color", shared.color("--color-error"))
      .text("The details panel could not load its data.");
  });

})());
