// src/components/UI/SinRomper.jsx
// v2.804.0: la inteligencia es una capa ARRIBA de la carga, no una dependencia.
// Si el impacto, las situaciones, el Centinela o el Panorama revientan, se
// apagan solos (no dibujan nada) y lo demás sigue: el movimiento se puede
// confirmar y guardar igual. El error queda en la consola para poder verlo.
import { Component } from 'react'

export default class SinRomper extends Component {
  constructor(props) {
    super(props)
    this.state = { roto: false }
  }

  static getDerivedStateFromError() {
    return { roto: true }
  }

  componentDidCatch(error) {
    console.error(`[${this.props.nombre || 'inteligencia'}] se apagó por un error`, error)
  }

  render() {
    return this.state.roto ? null : this.props.children
  }
}
