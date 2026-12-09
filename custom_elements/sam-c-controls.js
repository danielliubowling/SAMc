/*
 * This JS module defines custom HTML element for a two dimensional valence-arousal range control
 * and a dominance range control.
 *
 * First, load the module in the `head` of a HTML page:
 *
 *   <script type="module" src="sam-controls.js"></script>
 *
 * Now you can use the `valence-arousal-control` and `dominance-control` elements in the page body:
 *
 *   <valence-arousal-control valence="-0.5" arousal="0"></valence-arousal-control>
 *   <dominance-control dominance="-0.25"><dominance-control>
 *
 * The `valence`, `arousal`, and `dominance` attributes can be set from -1 to 1. A read-only `color`
 * attribute contains the background color for the current position in `rgb()` CSS functional
 * notation. A write-only `dominance` attribute on the valence-arousal control can be used to change
 * the lightness and saturation of its background gradient.
 */

function clamp(value, min, max) {
  return Math.max(min, Math.min(value, max))
}

function parseAndClampAttribute(value) {
  value = parseFloat(value)
  if (Number.isNaN(value)) {
    value = 0
  }
  return clamp(value, -1, 1)
}

class baseControl extends HTMLElement {
  constructor(canvasHeight, hostHeight) {
    super()

    // Create a wrapper div element and keep a reference.
    this.control = document.createElement('div')

    // Add markup inside the wrapper div element.
    this.control.innerHTML = `
      <canvas width="512" height="${canvasHeight}"></canvas>
      <div class="handle"><div><div class="swatch"></div></div></div>
    `

    // Create a style element with the CSS needed.
    const style = document.createElement('style')
    style.textContent = `
      :host
      {
        position: relative;
        display: block;
        width: 100%;
        height: ${hostHeight};
        border-radius: 1rem;
        overflow: hidden;
        touch-action: none;
      }
      :host > div
      {
        position: absolute;
        inset: 0;
      }
      *
      {
        user-select: none;
        -webkit-user-select: none;
      }
      div.handle
      {
        position: absolute;
        left: 0;
        top: 0;
        padding: 2px;
        background-clip: content-box;
      }
      div.handle > div
      {
        width: calc(2rem - 4px);
        height: calc(2rem - 4px);
        background: hsla(0 0% 100% / 80%);
        border-radius: 1rem;
        box-shadow: 0 1px 1px hsla(0 0% 0% / 10%), 0 2px 4px hsla(0 0% 0% / 10%);
      }
      div.swatch
      {
        position: absolute;
        inset: 0.5rem;
        border-radius: 1rem;
        box-shadow: inset 0 1px 1px hsla(0 0% 0% / 10%);
      }
      canvas
      {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
    `

    // Attach a shadow DOM tree and add the style and wrapper elements.
    const shadow = this.attachShadow({ mode: 'open' })
    shadow.appendChild(style)
    shadow.appendChild(this.control)

    // Get references to the handle and its color swatch.
    this.handle = this.control.querySelector('div.handle')
    this.swatch = this.handle.querySelector('div.swatch')

    // Set up and draw the background gradients.
    this.canvas = this.control.querySelector('canvas')
    this.ctx = this.canvas.getContext('2d')
    this.drawGradient()

    // Reposition handle on resize
    const resizeObserver = new ResizeObserver(() => {
      this.updateHandle()
    })
    resizeObserver.observe(this.control)
  }

  get color() {
    return this.getAttribute('color')
  }

  set color(color) {
    this.setAttribute('color', color)
  }

  addHandlers() {
    this.pointerDown = false
    const inputEvent = new CustomEvent('input')

    this.control.addEventListener('pointerdown', (event) => {
      this.control.setPointerCapture(event.pointerId)
      this.pointerDown = true
      this.position = this.positionFromEvent(event)
      this.updateHandle()
      this.dispatchEvent(inputEvent)
    })

    this.control.addEventListener('pointermove', (event) => {
      if (this.pointerDown) {
        this.position = this.positionFromEvent(event)
        this.updateHandle()
        this.dispatchEvent(inputEvent)
      }
    })

    this.control.addEventListener('pointerup', (event) => {
      this.pointerDown = false
    })
  }
}

class valenceArousalControl extends baseControl {
  static get observedAttributes() {
    return ['valence', 'arousal', 'dominance']
  }

  constructor() {
    super(512, '100%')
  }

  // The custom element is added to the page.
  connectedCallback() {
    // Add missing value attributes.
    ;['valence', 'arousal'].forEach((attribute) => {
      if (!this.hasAttribute(attribute)) {
        this.setAttribute(attribute, 0)
      }
    })

    // set up event handlers.
    this.addHandlers()
  }

  // Attributes of the custom element are changed, added, or removed.
  attributeChangedCallback(name, _oldValue, _newValue) {
    if (name == 'dominance') {
      this.drawGradient()
      this.color = this.currentColor()
      this.updateHandle()
    } else if (['valence', 'arousal'].includes(name)) {
      this.color = this.currentColor()
      this.updateHandle()
    }
  }

  get position() {
    return [
      parseAndClampAttribute(this.getAttribute('valence')),
      parseAndClampAttribute(this.getAttribute('arousal'))
    ]
  }

  get lightness() {
    return this.getAttribute('dominance')
  }

  set position(position) {
    this.setAttribute('valence', parseFloat(position[0].toFixed(3)))
    this.setAttribute('arousal', parseFloat(position[1].toFixed(3)))
    this.color = this.currentColor()
  }

  // Clear canvas and draw gradient.
  drawGradient() {
    const lightness = 45 + this.lightness * 5
    this.ctx.globalCompositeOperation = 'source-over'
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.ctx.globalCompositeOperation = 'screen'
    ;[
      [-0.125, -0.125, 0.125, 0.125,   0, 80],
      [1.25,    -0.25, 0.875, 0.125,  48, 85],
      [1.125,   1.125, 0.875, 0.875, 140, 60],
      [-0.125,  1.125, 0.175, 0.875, 224, 60],
    ].forEach((attributes, index) => {
      const radius = [this.canvas.width, this.canvas.height][index % 2]
      const gradient = this.ctx.createRadialGradient(
        this.canvas.width * attributes[0], this.canvas.height * attributes[1],
        radius * 0.25,
        this.canvas.width * attributes[2], this.canvas.height * attributes[3],
        radius - (radius * this.lightness * 0.125)
      )
      const saturation = attributes[5] + this.lightness * 10
      gradient.addColorStop(0, `hsl(${attributes[4]} ${saturation}% ${lightness}%)`)
      gradient.addColorStop(1, `hsl(${attributes[4]} ${saturation}% ${lightness}% / 0%)`)
      this.ctx.fillStyle = gradient
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    })
    this.ctx.globalCompositeOperation = 'destination-atop'
    this.ctx.fillStyle = 'white'
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    this.ctx.globalCompositeOperation = 'screen'
    const greyGradient = this.ctx.createRadialGradient(
      this.canvas.width * 0.5, this.canvas.height * 0.5,
      0,
      this.canvas.width * 0.5, this.canvas.height * 0.5,
      Math.min(this.canvas.width, this.canvas.height) * 0.5
    )
    greyGradient.addColorStop(0, `hsl(0 0% 80% / 25%)`)
    greyGradient.addColorStop(0.5, `hsl(0 0% 80% / 5%)`)
    greyGradient.addColorStop(1, `hsl(0 0% 80% / 0%)`)
    this.ctx.fillStyle = greyGradient
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
  }

  // Get color for current position from the background gradients.
  currentColor() {
    const components = this.ctx.getImageData(
      clamp(
        Math.floor((this.position[0] + 1) * this.canvas.width / 2),
        0,
        this.canvas.width - 1
      ),
      clamp(
        Math.floor((this.position[1] * -1 + 1) * this.canvas.height / 2),
        0,
        this.canvas.height - 1
      ),
      1,
      1
    ).data
    return `rgb(${components[0]} ${components[1]} ${components[2]})`
  }

  // Set handle position and its swatch color.
  updateHandle() {
    const controlRect = this.control.getBoundingClientRect()
    const handleRect = this.handle.getBoundingClientRect()
    const x = clamp(
      (this.position[0] + 1) * controlRect.width / 2 - handleRect.width / 2,
      0, controlRect.width - handleRect.width
    )
    const y = clamp(
      (this.position[1] * -1 + 1) * controlRect.height / 2 - handleRect.height / 2,
      0, controlRect.height - handleRect.height
    )
    this.handle.style.left = `${x}px`
    this.handle.style.top = `${y}px`
    this.swatch.style.background = this.color
  }

  // Return position given a pointer down or move event.
  positionFromEvent(event) {
    const controlRect = this.control.getBoundingClientRect()
    return [
      clamp(
        ((event.clientX - controlRect.left) / (controlRect.width) * 2 - 1), -1, 1
      ),
      clamp(
        ((event.clientY - controlRect.top) / (controlRect.height) * 2 - 1) * -1, -1, 1
      )
    ]
  }
}

class DominanceControl extends baseControl {
  static get observedAttributes() {
    return ['dominance']
  }

  constructor() {
    super(1, '2rem')
  }

  // The custom element is added to the page.
  connectedCallback() {
    // Add missing value attribute.
    if (!this.hasAttribute('dominance')) {
      this.setAttribute('dominance', 0)
    }

    // set up event handlers.
    this.addHandlers()
  }

  // Attributes of the custom element are changed, added, or removed.
  attributeChangedCallback(name, _oldValue, _newValue) {
    if (name == 'dominance') {
      this.color = this.currentColor()
      this.updateHandle()
    }
  }

  get position() {
    return parseAndClampAttribute(this.getAttribute('dominance'))
  }

  set position(dominance) {
    this.setAttribute('dominance', parseFloat(dominance.toFixed(3)))
    this.color = this.currentColor()
  }

  // Clear canvas and draw gradient.
  drawGradient() {
    const gradient = this.ctx.createLinearGradient(0, 0, this.canvas.width, 0)
    gradient.addColorStop(0, `hsl(0 0% 25%)`)
    gradient.addColorStop(1, `hsl(0 0% 75%)`)
    this.ctx.fillStyle = gradient
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
  }

  // Get color for current position from the background gradients.
  currentColor() {
    const components = this.ctx.getImageData(
      clamp(Math.floor((this.position + 1) * this.canvas.width / 2), 0, this.canvas.width - 1),
      0,
      1,
      1
    ).data
    return `rgb(${components[0]} ${components[1]} ${components[2]})`
  }

  // Set handle position and its swatch color.
  updateHandle() {
    const controlRect = this.control.getBoundingClientRect()
    const handleRect = this.handle.getBoundingClientRect()
    const x = clamp(
      (this.position + 1) * controlRect.width / 2 - handleRect.width / 2,
      0, controlRect.width - handleRect.width
    )
    this.handle.style.left = `${x}px`
    this.swatch.style.background = this.color
  }

  // Return position given a pointer down or move event.
  positionFromEvent(event) {
    const controlRect = this.control.getBoundingClientRect()
    return clamp(((event.clientX - controlRect.left) / (controlRect.width) * 2 - 1), -1, 1
    )
  }
}

// Register the custom elements.
customElements.define('valence-arousal-control', valenceArousalControl)
customElements.define('dominance-control', DominanceControl)
