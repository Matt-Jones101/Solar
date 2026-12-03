// --------------------------------------------------
// BILLBOARD ICON
// --------------------------------------------------

export function makeCircleIcon(
  colour: string
): string {
  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
    >
      <circle
        cx="32"
        cy="32"
        r="28"
        fill="${colour}"
      />
    </svg>
  `

  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(svg)
  )
}

export function makeSunFlareIcon(): string {
  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="256"
      height="256"
      viewBox="0 0 256 256"
    >
      <defs>
        <radialGradient id="core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffde1" stop-opacity="1" />
          <stop offset="18%" stop-color="#fff6ac" stop-opacity="1" />
          <stop offset="42%" stop-color="#ffd54b" stop-opacity="0.92" />
          <stop offset="70%" stop-color="#ff9f1c" stop-opacity="0.32" />
          <stop offset="100%" stop-color="#ff7a00" stop-opacity="0" />
        </radialGradient>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffe985" stop-opacity="0.5" />
          <stop offset="55%" stop-color="#ffb21b" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#ff8600" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle cx="128" cy="128" r="124" fill="url(#halo)" />
      <path d="M128 4L141 93L128 118L115 93Z" fill="#ffe9a1" fill-opacity="0.32" />
      <path d="M252 128L163 141L138 128L163 115Z" fill="#ffe9a1" fill-opacity="0.32" />
      <path d="M128 252L115 163L128 138L141 163Z" fill="#ffe9a1" fill-opacity="0.32" />
      <path d="M4 128L93 115L118 128L93 141Z" fill="#ffe9a1" fill-opacity="0.32" />
      <circle cx="128" cy="128" r="96" fill="url(#core)" />
      <circle cx="128" cy="128" r="34" fill="#fff8bd" fill-opacity="0.95" />
    </svg>
  `

  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(svg)
  )
}

export function makeIssIcon(): string {
  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
    >
      <rect x="3" y="25" width="20" height="14" rx="1" fill="#4d82bc" />
      <rect x="41" y="25" width="20" height="14" rx="1" fill="#4d82bc" />
      <rect x="24" y="27" width="16" height="10" rx="2" fill="#eef4fa" />
      <rect x="29" y="17" width="6" height="30" rx="1" fill="#cad8e5" />
      <path d="M23 32h18M32 16v32" stroke="#152738" stroke-width="2" />
      <circle cx="32" cy="22" r="4" fill="#f5d276" />
    </svg>
  `

  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(svg)
  )
}

export function makeJwstIcon(): string {
  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="64"
      height="64"
      viewBox="0 0 64 64"
    >
      <path d="M16 35h32l-5 13H21Z" fill="#d8aa55" />
      <path d="M18 35h28" stroke="#fff1b8" stroke-width="2" />
      <path d="M25 13h14l8 14-15 8-15-8Z" fill="#e7d18b" stroke="#6b5936" stroke-width="2" />
      <path d="M25 13l7 22 7-22M17 27h30" stroke="#8f7541" stroke-width="1.5" />
      <rect x="5" y="30" width="13" height="8" fill="#496f9e" />
      <rect x="46" y="30" width="13" height="8" fill="#496f9e" />
    </svg>
  `

  return (
    'data:image/svg+xml;charset=utf-8,' +
    encodeURIComponent(svg)
  )
}
