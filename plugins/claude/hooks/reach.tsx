import type { ClientModule } from 'claude-code'

// An empty layer over the companion. It draws nothing and only says that the pointer arrived.
const Reach: ClientModule<{ columns: number; rows: number }> = (props, surface) => {
  const { Box } = surface.elements
  surface.onPointer(event => {
    if (event.type === 'enter') surface.post('hello')
  })

  return <Box width={props.columns} height={props.rows} />
}

export default Reach
