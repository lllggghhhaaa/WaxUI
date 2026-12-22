/* Docs-site behaviour that must also work on statically rendered pages:
 * copy buttons on code blocks, the "On this page" outline, and the search shortcut. */
(() => {
    "use strict";

    // ---- Copy buttons (CodeBlock.razor) ----------------------------------------------
    document.addEventListener("click", async (event) => {
        const button = event.target instanceof Element ? event.target.closest("[data-copy]") : null;
        if (!button) return;

        const code = button.closest("[data-code]")?.querySelector("code");
        if (!code) return;

        const label = button.querySelector("[data-copy-label]");
        const copied = await copyText(code);
        if (label) label.textContent = copied ? "Copied" : "Press Ctrl+C";

        clearTimeout(button._copyTimer);
        button._copyTimer = setTimeout(() => { if (label) label.textContent = "Copy"; }, 1600);
    });

    // The async clipboard API needs a secure context and permission; embedded browsers
    // often refuse it. Fall back to selecting the code and the legacy copy command, and
    // leave the selection in place for a manual Ctrl+C if that fails too.
    async function copyText(code) {
        try {
            await navigator.clipboard.writeText(code.textContent ?? "");
            return true;
        } catch {
            const range = document.createRange();
            range.selectNodeContents(code);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);

            let copied = false;
            try {
                copied = document.execCommand("copy");
            } catch {
                copied = false;
            }

            if (copied) selection?.removeAllRanges();
            return copied;
        }
    }

    // ---- Search shortcut: Ctrl/Cmd+K or "/" focuses the sidebar filter -----------------
    document.addEventListener("keydown", (event) => {
        const target = event.target;
        const typing = target instanceof HTMLElement
            && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
        const shortcut = (event.key === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing);
        if (!shortcut) return;

        const search = document.getElementById("docs-search");
        if (!search) return;
        event.preventDefault();
        search.focus();
        search.select?.();
    });

    // ---- "On this page" outline ------------------------------------------------------
    let observer = null;

    function buildToc() {
        const host = document.querySelector("[data-toc-host]");
        if (!host) return;

        const headings = [...document.querySelectorAll("article [data-toc]")]
            .map(h => ({ heading: h, target: h.id ? h : h.closest("[id]") }))
            .filter(x => x.target);

        observer?.disconnect();
        host.replaceChildren();
        host.hidden = headings.length < 2;
        if (host.hidden) return;

        const title = document.createElement("p");
        title.className = "docs-toc-title";
        title.textContent = "On this page";

        const list = document.createElement("ul");
        const links = new Map();
        for (const { heading, target } of headings) {
            const item = document.createElement("li");
            if (heading.tagName === "H2") item.className = "docs-toc-group";
            const link = document.createElement("a");
            link.href = `${location.pathname}${location.search}#${target.id}`;
            link.textContent = heading.dataset.tocLabel || heading.textContent.trim();
            item.append(link);
            list.append(item);
            links.set(target, link);
        }
        host.append(title, list);

        // Highlight the last section whose top has scrolled past the upper fifth.
        const visible = new Set();
        observer = new IntersectionObserver(entries => {
            for (const entry of entries) {
                if (entry.isIntersecting) visible.add(entry.target); else visible.delete(entry.target);
            }
            const current = [...links.keys()].find(t => visible.has(t));
            for (const [target, link] of links) link.classList.toggle("active", target === current);
        }, { rootMargin: "0px 0px -70% 0px" });
        for (const target of links.keys()) observer.observe(target);
    }

    let pending = 0;
    const scheduleToc = () => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(buildToc);
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scheduleToc);
    else scheduleToc();

    // Enhanced navigation swaps the page content without reloading this script.
    window.Blazor?.addEventListener?.("enhancedload", scheduleToc);
})();
