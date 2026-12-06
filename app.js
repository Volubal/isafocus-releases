// Fills the page from the published GitHub releases: the button for this
// system, every platform, the latest notes and the older versions.
;(() => {
  const REPO = "Volubal/isafocus-releases"
  const source = new URLSearchParams(location.search).get("source") || `https://api.github.com/repos/${REPO}/releases?per_page=50`

  const SYSTEMS = {
    macos: {
      name: "macOS",
      detail: "Apple Silicon et Intel · macOS 13 ou plus",
      files: [{ label: ".dmg", test: /\.dmg$/ }],
      hint: "Si macOS bloque l’app au premier lancement : Réglages › Confidentialité et sécurité › Ouvrir quand même.",
    },
    windows: {
      name: "Windows",
      detail: "Windows 10 ou plus · 64 bits",
      files: [
        { label: ".exe", test: /-setup\.exe$/ },
        { label: ".msi", test: /\.msi$/ },
      ],
      hint: "Si SmartScreen s’affiche : Informations complémentaires › Exécuter quand même.",
    },
    linux: {
      name: "Linux",
      detail: "x64",
      files: [
        { label: ".AppImage", test: /\.AppImage$/ },
        { label: ".deb", test: /\.deb$/ },
        { label: ".rpm", test: /\.rpm$/ },
      ],
      hint: "AppImage : toutes les distributions · .deb : Debian, Ubuntu · .rpm : Fedora, openSUSE",
    },
  }

  const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" /></svg>`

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
        return asset && { label: kind.label, url: asset.browser_download_url, size: asset.size }
      })
      .filter(Boolean)

  function notesHtml(notes) {
    const lines = (notes || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
    const items = lines.filter((line) => /^[-*•]\s/.test(line)).map((line) => line.replace(/^[-*•]\s+/, ""))
    if (items.length === 0) return lines.map((line) => `<p>${escape(line)}</p>`).join("")
    return `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>`
  }

  const version = (release) => release.tag_name.replace(/^v/, "")

  function hero(latest, os) {
    const file = os && filesFor(latest, os)[0]
    if (!file) return
    document.getElementById("cta").innerHTML = `
      <a class="button big" href="${escape(file.url)}">${ICON}Télécharger pour ${SYSTEMS[os].name}</a>
      <p class="muted">Version ${escape(version(latest))} · ${megabytes(file.size)} · <a href="#systemes">autres systèmes</a></p>`
  }

  function card(latest, os, detected) {
    const files = filesFor(latest, os)
    if (files.length === 0) return ""
    const system = SYSTEMS[os]
    return `
      <article class="card${os === detected ? " detected" : ""}">
        <h3>${system.name}</h3>
        <p class="muted">${system.detail}</p>
        <div class="buttons">
          ${files
            .map(
              (file, i) =>
                `<a class="button${i ? " quiet" : ""}" href="${escape(file.url)}">${i ? "" : ICON}${file.label}<span>${megabytes(file.size)}</span></a>`,
            )
            .join("")}
        </div>
        <p class="hint">${escape(system.hint)}</p>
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
    hero(latest, os)
    document.getElementById("releases").innerHTML = `
      <section id="systemes">
        <h2>Toutes les plateformes</h2>
        <div class="cards">${Object.keys(SYSTEMS)
          .map((system) => card(latest, system, os))
          .join("")}</div>
      </section>
      <section>
        <h2>Nouveautés de la ${escape(version(latest))}</h2>
        <p class="muted date">${longDate(latest.published_at)}</p>
        <div class="notes">${notesHtml(latest.body)}</div>
      </section>
      ${history(older)}`
  }

  fetch(source, { headers: { Accept: "application/vnd.github+json" } })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
    .then(render)
    .catch(() => {
      // GitHub unreachable: the button still leads to the releases.
    })
})()
