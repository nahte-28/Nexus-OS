// Fills in the newest release of each app from GitHub; without it the buttons open the releases page.
const wanted = {
  desktop: { tag: 'desktop-v', asset: 'nexus-os-setup.exe' },
  deb: { tag: 'desktop-v', asset: 'nexus-os.deb' },
  appimage: { tag: 'desktop-v', asset: 'nexus-os.AppImage' },
  companion: { tag: 'companion-v', asset: 'nexus-companion.apk' },
  watch: { tag: 'companion-v', asset: 'nexus-watch.apk' },
}
const build = (tag) => Number(tag.split('.').pop()) || 0
fetch('https://api.github.com/repos/nahte-28/Nexus-OS/releases?per_page=40')
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((releases) => {
    for (const [key, w] of Object.entries(wanted)) {
      const best = releases
        .filter((r) => !r.draft && !r.prerelease && r.tag_name.startsWith(w.tag) && r.assets.some((a) => a.name === w.asset))
        .sort((a, b) => build(b.tag_name) - build(a.tag_name))[0]
      const version = document.querySelector(`[data-version="${key}"]`)
      const link = document.querySelector(`[data-link="${key}"]`)
      if (!best) {
        if (version) version.textContent = 'Nog geen versie gevonden.'
        continue
      }
      const asset = best.assets.find((a) => a.name === w.asset)
      link.href = asset.browser_download_url
      link.removeAttribute('aria-disabled')
      if (!version) continue
      version.textContent = `Versie ${best.tag_name.slice(w.tag.length)}, ${new Date(best.published_at).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric' })}`
    }
  })
  .catch(() => {
    for (const el of document.querySelectorAll('[data-version]')) el.textContent = 'Kon de nieuwste versie niet ophalen: de knop opent de lijst met versies.'
    for (const el of document.querySelectorAll('[data-link]')) el.removeAttribute('aria-disabled')
  })
