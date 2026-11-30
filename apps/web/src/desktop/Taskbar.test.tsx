import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { WindowsProvider } from '../state/WindowsContext'
import { Taskbar } from './Taskbar'

afterEach(cleanup)

const taskbar = () =>
  render(
    <WindowsProvider>
      <Taskbar onOpenApp={vi.fn()} onSearch={vi.fn()} />
    </WindowsProvider>,
  )

describe('Taskbar Start', () => {
  it('zegt dat Start een menu opent', () => {
    taskbar()
    const start = screen.getByRole('button', { name: 'Start' })
    expect(start.getAttribute('aria-haspopup')).toBe('menu')
    fireEvent.click(start)
    expect(start.getAttribute('aria-controls')).toBe('nx-startmenu')
    expect(document.getElementById('nx-startmenu')?.getAttribute('role')).toBe('menu')
  })

  it('geeft de focus terug aan Start na Escape', () => {
    taskbar()
    const start = screen.getByRole('button', { name: 'Start' })
    fireEvent.click(start)
    const box = screen.getByRole('textbox', { name: 'Zoek apps' })
    box.focus()
    expect(document.activeElement).toBe(box)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'Startmenu' })).toBeNull()
    expect(document.activeElement).toBe(start)
  })

  it('laat de focus staan als je buiten het menu ergens anders werkt', () => {
    render(
      <WindowsProvider>
        <input aria-label="Elders" />
        <Taskbar onOpenApp={vi.fn()} onSearch={vi.fn()} />
      </WindowsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    const elsewhere = screen.getByRole('textbox', { name: 'Elders' })
    elsewhere.focus()
    fireEvent.pointerDown(elsewhere)
    expect(screen.queryByRole('menu', { name: 'Startmenu' })).toBeNull()
    expect(document.activeElement).toBe(elsewhere)
  })
})
