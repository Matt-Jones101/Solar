import {
  createEventId,
  downloadHistoricalEvents,
  formatEventDate,
  type HistoricalEvent,
  saveHistoricalEvents,
  sortHistoricalEvents,
  validateHistoricalEvent,
} from './historicalEvents'
import {
  MONTH_NAMES,
} from './calendar'
import {
  areEventMarkersEnabled,
  getHistoricalEvents,
  hideEditMarker,
  setEventMarkersEnabled,
  setHistoricalEvents,
  showEditMarker,
} from './eventMarkers'

// --------------------------------------------------
// HISTORICAL EVENTS DIALOG
// --------------------------------------------------

export type EventsDialogOptions = {
  // Jump the clock to the event, frame it on Earth and ping it.
  goToEvent: (event: HistoricalEvent) => void
  // Turn the camera to look down on a spot without changing the time.
  focusLocation: (latitude: number, longitude: number) => void
  // Where on Earth the camera is looking, for placing a new event.
  getViewLocation: () => { latitude: number, longitude: number } | undefined
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  children: Array<Node | string> = []
): HTMLElementTagNameMap[K] {
  const node =
    document.createElement(tag)

  Object.assign(node, properties)

  for (const child of children) {
    node.append(child)
  }

  return node
}

function field(
  labelText: string,
  input: HTMLElement,
  hint?: string
) {
  const label =
    element('label', { className: 'solar-events-field' }, [
      element('span', { textContent: labelText }),
      input,
    ])

  if (hint) {
    label.append(
      element('small', { textContent: hint })
    )
  }

  return label
}

function roundCoordinate(
  value: number
) {
  return Math.round(value * 10_000) / 10_000
}

export function createEventsDialog(
  options: EventsDialogOptions
) {
  const openButton =
    element('button', {
      type: 'button',
      className: 'solar-events-button',
      textContent: 'Events',
      title: 'Historical events',
    })

  const panel =
    element('section', {
      className: 'solar-events-panel',
      hidden: true,
    })

  panel.setAttribute('aria-label', 'Historical events')

  document.body.append(openButton, panel)

  let editing: HistoricalEvent | undefined
  let isNew = false
  let filterText = ''
  let status = ''

  function setStatus(
    text: string
  ) {
    status = text
    const node =
      panel.querySelector('.solar-events-status')

    if (node) {
      node.textContent = text
    }
  }

  async function persist(
    events: HistoricalEvent[]
  ) {
    const sorted =
      sortHistoricalEvents(events)

    setHistoricalEvents(sorted)

    if (await saveHistoricalEvents(sorted)) {
      setStatus('Saved to public/historical-events.json.')
    } else {
      setStatus('This copy can\'t save to the repo. Use Download to keep your changes.')
    }
  }

  function close() {
    panel.hidden = true
    editing = undefined
    hideEditMarker()
  }

  function renderHeader(
    title: string
  ) {
    const closeButton =
      element('button', {
        type: 'button',
        className: 'solar-events-close',
        textContent: '×',
        title: 'Close',
      })

    closeButton.addEventListener('click', close)

    return element('div', { className: 'solar-info-header' }, [
      element('h2', { textContent: title }),
      closeButton,
    ])
  }

  function renderList() {
    const events =
      getHistoricalEvents()

    const markersToggle =
      element('input', {
        type: 'checkbox',
        checked: areEventMarkersEnabled(),
      })

    markersToggle.addEventListener('change', () => {
      setEventMarkersEnabled(markersToggle.checked)
    })

    const search =
      element('input', {
        type: 'search',
        placeholder: 'Search events',
        value: filterText,
      })

    const addButton =
      element('button', {
        type: 'button',
        textContent: 'Add event',
      })

    addButton.addEventListener('click', () => {
      const location =
        options.getViewLocation() ??
        { latitude: 0, longitude: 0 }

      isNew = true
      startEditing({
        id: '',
        title: '',
        year: new Date().getUTCFullYear(),
        era: 'AD',
        latitude: roundCoordinate(location.latitude),
        longitude: roundCoordinate(location.longitude),
        place: '',
        description: '',
      })
    })

    const downloadButton =
      element('button', {
        type: 'button',
        textContent: 'Download',
        title: 'Download historical-events.json',
      })

    downloadButton.addEventListener('click', () => {
      downloadHistoricalEvents(getHistoricalEvents())
    })

    const list =
      element('ol', { className: 'solar-events-list' })

    const count =
      element('p', { className: 'solar-events-count' })

    function fillList() {
      const needle =
        filterText.trim().toLowerCase()

      const shown =
        needle
          ? events.filter(event =>
            `${event.title} ${event.place} ${formatEventDate(event)}`
              .toLowerCase()
              .includes(needle)
          )
          : events

      count.textContent =
        needle
          ? `${shown.length} of ${events.length} events`
          : `${events.length} events`

      list.replaceChildren(
        ...shown.map(event => {
          const goButton =
            element('button', {
              type: 'button',
              textContent: 'Go to',
            })

          goButton.addEventListener('click', () => {
            options.goToEvent(event)
          })

          const editButton =
            element('button', {
              type: 'button',
              textContent: 'Edit',
            })

          editButton.addEventListener('click', () => {
            isNew = false
            startEditing({ ...event })
          })

          return element('li', {}, [
            element('div', { className: 'solar-events-row-text' }, [
              element('span', {
                className: 'solar-events-date',
                textContent: formatEventDate(event),
              }),
              element('strong', { textContent: event.title }),
              element('span', {
                className: 'solar-events-place',
                textContent: event.place,
              }),
            ]),
            element('div', { className: 'solar-events-row-actions' }, [
              goButton,
              editButton,
            ]),
          ])
        })
      )
    }

    search.addEventListener('input', () => {
      filterText = search.value
      fillList()
    })

    fillList()

    panel.replaceChildren(
      renderHeader('Historical events'),
      element('label', { className: 'solar-events-check' }, [
        markersToggle,
        ' Ping markers on Earth as time passes each event',
      ]),
      element('div', { className: 'solar-events-toolbar' }, [
        search,
        addButton,
        downloadButton,
      ]),
      count,
      list,
      element('p', {
        className: 'solar-events-status',
        textContent: status,
      })
    )
  }

  function startEditing(
    event: HistoricalEvent
  ) {
    editing = event
    renderForm()
    options.focusLocation(
      event.latitude,
      event.longitude
    )
  }

  function renderForm() {
    if (!editing) {
      renderList()
      return
    }

    const draft =
      editing

    const title =
      element('input', { type: 'text', value: draft.title })

    const year =
      element('input', {
        type: 'number',
        min: '1',
        step: '1',
        value: String(draft.year),
      })

    const era =
      element('select', {}, [
        element('option', { value: 'AD', textContent: 'AD' }),
        element('option', { value: 'BC', textContent: 'BC' }),
      ])

    era.value = draft.era

    const month =
      element('select', {}, [
        element('option', { value: '', textContent: 'Unknown' }),
        ...MONTH_NAMES.map((name, index) =>
          element('option', {
            value: String(index + 1),
            textContent: name,
          })
        ),
      ])

    month.value =
      draft.month ? String(draft.month) : ''

    const day =
      element('input', {
        type: 'number',
        min: '1',
        max: '31',
        step: '1',
        value: draft.day ? String(draft.day) : '',
        placeholder: 'Unknown',
      })

    const time =
      element('input', {
        type: 'text',
        value: draft.timeUtc ?? '',
        placeholder: 'Local noon',
      })

    const calendar =
      element('select', {}, [
        element('option', { value: '', textContent: 'Usual for the date' }),
        element('option', { value: 'julian', textContent: 'Julian (old style)' }),
        element('option', { value: 'gregorian', textContent: 'Gregorian' }),
      ])

    calendar.value =
      draft.calendar ?? ''

    const approximate =
      element('input', {
        type: 'checkbox',
        checked: Boolean(draft.approximate),
      })

    const latitude =
      element('input', {
        type: 'number',
        min: '-90',
        max: '90',
        step: 'any',
        value: String(draft.latitude),
      })

    const longitude =
      element('input', {
        type: 'number',
        min: '-180',
        max: '180',
        step: 'any',
        value: String(draft.longitude),
      })

    const place =
      element('input', { type: 'text', value: draft.place })

    const description =
      element('textarea', { rows: 3, value: draft.description })

    const error =
      element('p', { className: 'solar-events-error' })

    function readForm(): HistoricalEvent {
      const result: HistoricalEvent = {
        id: draft.id,
        title: title.value.trim(),
        year: Number(year.value),
        era: era.value === 'BC' ? 'BC' : 'AD',
        latitude: Number(latitude.value),
        longitude: Number(longitude.value),
        place: place.value.trim(),
        description: description.value.trim(),
      }

      if (month.value) {
        result.month = Number(month.value)
      }

      if (day.value) {
        result.day = Number(day.value)
      }

      if (time.value.trim()) {
        result.timeUtc = time.value.trim()
      }

      if (calendar.value === 'julian' || calendar.value === 'gregorian') {
        result.calendar = calendar.value
      }

      if (approximate.checked) {
        result.approximate = true
      }

      return result
    }

    function moveMarkerFromInputs() {
      const lat = Number(latitude.value)
      const lon = Number(longitude.value)

      if (
        Number.isFinite(lat) &&
        Number.isFinite(lon)
      ) {
        showEditMarker(lat, lon, onMarkerMoved)
      }
    }

    function onMarkerMoved(
      lat: number,
      lon: number
    ) {
      latitude.value = String(roundCoordinate(lat))
      longitude.value = String(roundCoordinate(lon))
    }

    latitude.addEventListener('input', moveMarkerFromInputs)
    longitude.addEventListener('input', moveMarkerFromInputs)

    showEditMarker(
      draft.latitude,
      draft.longitude,
      onMarkerMoved
    )

    const saveButton =
      element('button', {
        type: 'submit',
        textContent: isNew ? 'Add event' : 'Save',
        className: 'solar-events-primary',
      })

    const cancelButton =
      element('button', { type: 'button', textContent: 'Cancel' })

    cancelButton.addEventListener('click', () => {
      editing = undefined
      hideEditMarker()
      renderList()
    })

    const actions =
      element('div', { className: 'solar-events-form-actions' }, [
        saveButton,
        cancelButton,
      ])

    if (!isNew) {
      const deleteButton =
        element('button', {
          type: 'button',
          textContent: 'Delete',
          className: 'solar-events-danger',
        })

      deleteButton.addEventListener('click', async () => {
        if (!window.confirm(`Delete "${draft.title}"?`)) {
          return
        }

        editing = undefined
        hideEditMarker()
        await persist(
          getHistoricalEvents().filter(event => event.id !== draft.id)
        )
        renderList()
      })

      actions.append(deleteButton)
    }

    const form =
      element('form', { className: 'solar-events-form' }, [
        field('Title', title),
        element('div', { className: 'solar-events-grid' }, [
          field('Year', year),
          field('Era', era),
          field('Month', month),
          field('Day', day),
        ]),
        element('div', { className: 'solar-events-grid' }, [
          field('Time (UTC)', time, 'HH:MM'),
          field('Calendar', calendar),
        ]),
        element('label', { className: 'solar-events-check' }, [
          approximate,
          ' Date is approximate',
        ]),
        element('div', { className: 'solar-events-grid' }, [
          field('Latitude', latitude),
          field('Longitude', longitude),
        ]),
        element('p', {
          className: 'solar-events-hint',
          textContent: 'Drag the blue marker on the globe to move the event.',
        }),
        field('Place', place),
        field('Description', description),
        error,
        actions,
      ])

    form.addEventListener('submit', async (submitEvent) => {
      submitEvent.preventDefault()

      const next =
        readForm()

      const problem =
        validateHistoricalEvent(next)

      if (problem) {
        error.textContent = problem
        return
      }

      if (isNew) {
        next.id = createEventId(next.title)
      }

      const others =
        getHistoricalEvents().filter(event => event.id !== next.id)

      editing = undefined
      hideEditMarker()
      await persist([...others, next])
      renderList()
    })

    panel.replaceChildren(
      renderHeader(isNew ? 'Add event' : 'Edit event'),
      form
    )

    title.focus()
  }

  openButton.addEventListener('click', () => {
    if (!panel.hidden) {
      close()
      return
    }

    panel.hidden = false
    renderForm()
  })

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden && editing) {
      editing = undefined
      hideEditMarker()
      renderList()
    }
  })

  return {
    refresh() {
      if (!panel.hidden && !editing) {
        renderList()
      }
    },
  }
}
