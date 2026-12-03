import {
  JulianDate,
} from 'cesium'
import {
  SECONDS_PER_DAY,
  SECONDS_PER_YEAR,
} from './timeline'
import {
  viewer,
} from './viewer'

// --------------------------------------------------
// TIMELINE ZOOM MENU
// --------------------------------------------------
//
// Right-clicking the timeline offers quick zoom levels, each centred on the
// clock's current time. Right-dragging still zooms the timeline as before;
// the menu only opens when the right button is released without moving.

const ZOOM_LEVELS: Array<[label: string, seconds: number]> = [
  ['Days', 10 * SECONDS_PER_DAY],
  ['Months', SECONDS_PER_YEAR],
  ['Years', 12 * SECONDS_PER_YEAR],
  ['Decades', 120 * SECONDS_PER_YEAR],
  ['Centuries', 1_200 * SECONDS_PER_YEAR],
  ['Millennia', 10_000 * SECONDS_PER_YEAR],
]

// A right press that moves further than this is a drag-zoom, not a click.
const CLICK_SLOP_PIXELS = 4

function zoomTimelineAroundNow(
  spanSeconds: number
) {
  const centre =
    viewer.clock.currentTime

  viewer.timeline?.zoomTo(
    JulianDate.addSeconds(centre, -spanSeconds / 2, new JulianDate()),
    JulianDate.addSeconds(centre, spanSeconds / 2, new JulianDate())
  )
}

const menu =
  document.createElement('div')

menu.className =
  'solar-timeline-menu'

menu.setAttribute('role', 'menu')
menu.hidden = true

for (const [label, seconds] of ZOOM_LEVELS) {
  const item =
    document.createElement('button')

  item.type = 'button'
  item.textContent = label
  item.setAttribute('role', 'menuitem')

  item.addEventListener('click', () => {
    zoomTimelineAroundNow(seconds)
    closeMenu()
  })

  menu.append(item)
}

document.body.append(menu)

function closeMenu() {
  menu.hidden = true
}

function openMenu(
  x: number,
  y: number
) {
  menu.hidden = false

  // The timeline sits at the bottom, so the menu opens upwards from the
  // pointer and stays inside the window.
  const { width, height } =
    menu.getBoundingClientRect()

  menu.style.left =
    `${Math.max(4, Math.min(x, window.innerWidth - width - 4))}px`

  menu.style.top =
    `${Math.max(4, y - height)}px`

  menu.querySelector('button')?.focus()
}

const timelineElement =
  viewer.timeline?.container as HTMLElement | undefined

let rightPress:
  | { x: number, y: number }
  | undefined

if (timelineElement) {
  timelineElement.addEventListener(
    'pointerdown',
    (event) => {
      rightPress =
        event.button === 2
          ? { x: event.clientX, y: event.clientY }
          : undefined
    },
    true
  )

  timelineElement.addEventListener(
    'contextmenu',
    (event) => {
      event.preventDefault()

      const moved =
        rightPress &&
        Math.hypot(
          event.clientX - rightPress.x,
          event.clientY - rightPress.y
        ) > CLICK_SLOP_PIXELS

      rightPress = undefined

      if (!moved) {
        openMenu(event.clientX, event.clientY)
      }
    }
  )
}

document.addEventListener(
  'pointerdown',
  (event) => {
    if (
      !menu.hidden &&
      !menu.contains(event.target as Node)
    ) {
      closeMenu()
    }
  },
  true
)

window.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      closeMenu()
    }
  }
)
