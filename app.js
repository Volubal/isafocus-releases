// Fills the page from the published GitHub releases: the button for this
// system, every platform, how to open the app the first time, the latest
// notes and the older versions.
;(() => {
  const REPO = "Volubal/isafocus-releases"
  const INSTALL = "curl -fsSL https://volubal.github.io/isafocus-releases/install.sh | bash"
  const source = new URLSearchParams(location.search).get("source") || `https://api.github.com/repos/${REPO}/releases?per_page=50`

  const SYSTEMS = {
    macos: {
      name: "macOS",
      detail: "Apple Silicon et Intel · macOS 13 ou plus",
      files: [{ label: ".dmg", test: /\.dmg$/ }],
      install: { label: "En une ligne, dans le Terminal :", text: INSTALL },
      stepsLabel: "Ou avec le .dmg :",
      steps: [
        "Ouvre le .dmg et glisse ISAFocus dans Applications.",
        "Ouvre ISAFocus une première fois et ferme l’alerte.",
        "Réglages Système › Confidentialité et sécurité : descends jusqu’à « Ouvrir quand même », clique, puis confirme.",
      ],
    },
    windows: {
      name: "Windows",
      detail: "Windows 10 ou plus · 64 bits",
      files: [
        { label: ".exe", test: /-setup\.exe$/ },
        { label: ".msi", test: /\.msi$/ },
      ],
      steps: ["Lance l’installateur.", "Si SmartScreen s’affiche : « Informations complémentaires » › « Exécuter quand même »."],
    },
    linux: {
      name: "Linux",
      detail: "x64",
      files: [
        { label: ".AppImage", test: /\.AppImage$/, command: (file) => `chmod +x ${file} && ./${file}` },
        { label: ".deb", test: /\.deb$/, command: (file) => `sudo apt install ./${file}` },
        { label: ".rpm", test: /\.rpm$/, command: (file) => `sudo dnf install ./${file}` },
      ],
      hint: "AppImage : toutes les distributions · .deb : Debian, Ubuntu · .rpm : Fedora, openSUSE",
      lead: "Dans un terminal, depuis le dossier du téléchargement :",
    },
  }

  const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" /></svg>`
  const COPY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg>`
  const keys = (...names) => names.map((name) => `<kbd>${name}</kbd>`).join(" ")

  const escape = (text) =>
    String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

  const megabytes = (bytes) => {
    const mb = bytes / 1_000_000
    return `${mb.toLocaleString("fr-FR", { maximumFractionDigits: mb < 10 ? 1 : 0 })} Mo`
  }

  const longDate = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })

  function detectSystem() {
    const platform = (navigator.userAgentData?.platform || navigator.platform || "").toLowerCase()
    const agent = navigator.userAgent.toLowerCase()
    if (/android|iphone|ipad|ipod/.test(agent) || (navigator.maxTouchPoints > 1 && /mac/.test(platform))) return null
    if (/mac/.test(platform) || /mac os x/.test(agent)) return "macos"
    if (/win/.test(platform) || /windows/.test(agent)) return "windows"
    if (/linux|x11/.test(platform) || /linux|x11/.test(agent)) return "linux"
    return null
  }

  /** The downloads of a release, for one system, in its order of preference. */
  const filesFor = (release, os) =>
    SYSTEMS[os].files
      .map((kind) => {
        const asset = release.assets.find((a) => kind.test.test(a.name))
        return (
          asset && {
            label: kind.label,
            url: asset.browser_download_url,
            size: asset.size,
            command: kind.command?.(asset.name),
          }
        )
      })
      .filter(Boolean)

  /** The notes of a release: `### Rubrique` headings over `- **Titre** : détail` items, or plain lines. */
  function notesHtml(notes) {
    const groups = []
    for (const raw of (notes || "").split("\n")) {
      const line = raw.trim()
      if (!line) continue
      const heading = /^#+\s+(.+)$/.exec(line)
      if (heading) groups.push({ title: heading[1], items: [] })
      else {
        if (groups.length === 0) groups.push({ title: null, items: [] })
        groups.at(-1).items.push(line.replace(/^[-*•]\s+/, ""))
      }
    }
    const inline = (text) => escape(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    return groups
      .filter((group) => group.items.length > 0)
      .map(
        (group) =>
          `${group.title ? `<h3>${escape(group.title)}</h3>` : ""}<ul>${group.items.map((item) => `<li><span>${inline(item)}</span></li>`).join("")}</ul>`,
      )
      .join("")
  }

  const version = (release) => release.tag_name.replace(/^v/, "")

  /** The newest release with files for a system: a version can come out for macOS first. */
  const newestFor = (releases, os) => releases.find((release) => filesFor(release, os).length > 0)

  function hero(release, os) {
    const file = release && filesFor(release, os)[0]
    if (!file) return
    if (os === "macos") {
      document.getElementById("cta").innerHTML = `
        <div class="install">
          <div class="command big"><code>${escape(INSTALL)}</code><button type="button" data-copy="${escape(INSTALL)}">${COPY_ICON}<span>Copier</span></button></div>
          <ol class="how">
            <li><span>Copie la ligne</span></li>
            <li><span>Ouvre <strong>Terminal</strong> : ${keys("⌘", "espace")}, tape « Terminal », ${keys("↩")}</span></li>
            <li><span>Colle avec ${keys("⌘", "V")}, puis ${keys("↩")}</span></li>
          </ol>
        </div>
        <p class="muted">Version ${escape(version(release))} · <a href="${escape(file.url)}" data-os="${os}">ou le .dmg</a> (${megabytes(file.size)}) · <a href="#systemes">autres systèmes</a></p>`
      return
    }
    document.getElementById("cta").innerHTML = `
      <a class="button big" href="${escape(file.url)}" data-os="${os}">${ICON}Télécharger pour ${SYSTEMS[os].name}</a>
      <p class="muted">Version ${escape(version(release))} · ${megabytes(file.size)} · <a href="#systemes">autres systèmes</a></p>`
  }

  function card(release, latest, os, detected) {
    const files = release ? filesFor(release, os) : []
    if (files.length === 0) return ""
    const system = SYSTEMS[os]
    const older = release === latest ? "" : ` · version ${escape(version(release))}`
    return `
      <article class="card${os === detected ? " detected" : ""}">
        <h3>${system.name}</h3>
        <p class="muted">${system.detail}${older}</p>
        <div class="buttons">
          ${files
            .map(
              (file, i) =>
                `<a class="button${i ? " quiet" : ""}" href="${escape(file.url)}" data-os="${os}">${i ? "" : ICON}${file.label}<span>${megabytes(file.size)}</span></a>`,
            )
            .join("")}
        </div>
        ${system.hint ? `<p class="hint">${escape(system.hint)}</p>` : ""}
      </article>`
  }

  const command = (label, text) => `
    <p class="label">${escape(label)}</p>
    <div class="command"><code>${escape(text)}</code><button type="button" data-copy="${escape(text)}">Copier</button></div>`

  /** How to get past the system's warning the first time, for one system. */
  function opening(release, os, detected) {
    const files = release ? filesFor(release, os) : []
    if (files.length === 0) return ""
    const system = SYSTEMS[os]
    const commands = files.filter((file) => file.command).map((file) => command(file.label, file.command))
    return `
      <article class="card${os === detected ? " detected" : ""}" data-opening="${os}">
        <h3>${system.name}</h3>
        ${system.install ? command(system.install.label, system.install.text) : ""}
        ${system.stepsLabel ? `<p class="label">${escape(system.stepsLabel)}</p>` : ""}
        ${system.steps ? `<ol class="steps">${system.steps.map((step) => `<li>${escape(step)}</li>`).join("")}</ol>` : ""}
        ${system.lead ? `<p>${escape(system.lead)}</p>` : ""}
        ${commands.join("")}
      </article>`
  }

  function history(older) {
    if (older.length === 0) return ""
    return `
      <section>
        <h2>Versions précédentes</h2>
        <div class="history">
          ${older
            .map(
              (release) => `
          <details>
            <summary><strong>${escape(version(release))}</strong><span class="muted">${longDate(release.published_at)}</span></summary>
            <div class="notes">${notesHtml(release.body)}</div>
            <p class="files">${Object.keys(SYSTEMS)
              .flatMap((os) => filesFor(release, os).map((f) => `<a href="${escape(f.url)}">${SYSTEMS[os].name} ${f.label}</a>`))
              .join("")}</p>
          </details>`,
            )
            .join("")}
        </div>
      </section>`
  }

  function render(releases) {
    const published = releases
      .filter((release) => !release.draft && !release.prerelease)
      .sort((a, b) => new Date(b.published_at) - new Date(a.published_at))
    const [latest, ...older] = published
    if (!latest) {
      document.getElementById("cta").innerHTML = `<span class="button big disabled">Bientôt disponible</span>`
      return
    }
    const os = detectSystem()
    const systems = Object.keys(SYSTEMS)
    const releaseFor = Object.fromEntries(systems.map((system) => [system, newestFor(published, system)]))
    if (os) hero(releaseFor[os], os)
    document.getElementById("releases").innerHTML = `
      <section id="systemes">
        <h2>Toutes les plateformes</h2>
        <div class="cards">${systems.map((system) => card(releaseFor[system], latest, system, os)).join("")}</div>
      </section>
      <section id="ouverture">
        <h2>Première ouverture</h2>
        <div class="cards stack">${[...systems]
          .sort((a, b) => (b === os) - (a === os))
          .map((system) => opening(releaseFor[system], system, os))
          .join("")}</div>
      </section>
      <section>
        <h2>Nouveautés de la ${escape(version(latest))}</h2>
        <p class="muted date">${longDate(latest.published_at)}</p>
        <div class="notes">${notesHtml(latest.body)}</div>
      </section>
      ${history(older)}`
  }

  /** After a download starts, the steps for that system. */
  function showOpening(os) {
    for (const card of document.querySelectorAll("[data-opening]")) card.classList.toggle("detected", card.dataset.opening === os)
    setTimeout(() => document.getElementById("ouverture")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200)
  }

  document.addEventListener("click", (event) => {
    const copy = event.target.closest("[data-copy]")
    if (copy) {
      navigator.clipboard.writeText(copy.dataset.copy).then(() => {
        const label = copy.querySelector("span") ?? copy
        label.textContent = "Copié"
        copy.closest(".install")?.classList.add("copied")
        setTimeout(() => (label.textContent = "Copier"), 1500)
      })
      return
    }
    const download = event.target.closest("a[data-os]")
    if (download) showOpening(download.dataset.os)
  })

  fetch(source, { headers: { Accept: "application/vnd.github+json" } })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then(render)
    .catch(() => {
      // GitHub unreachable: the button still leads to the releases.
    })
})()
