import { extras } from './api.js';
import { useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin } from '@dnd-kit/core';
import { rupees, photoUrl } from './api.js';
import { nextStep } from './shared.jsx';

const lanes = [['new', 'New', '#2a6fdb'], ['preparing', 'Preparing', '#e08a1e'], ['ready', 'Ready', '#2e8b47']];

function Card({ order, picture, onNext }) {
  const step = nextStep[order.status];
  return (
    <>
      <div className="row"><b>#{order.number} · {order.table}</b><b>{rupees(order.total)}</b></div>
      <div className="what">
        <img src={picture(order.lines[0]?.name)} alt="" draggable={false} />
        <p>{order.customer}<br />{order.lines.map((l) => `${l.name} × ${l.qty}${extras(l) ? ` (${extras(l)})` : ''}`).join(', ')}</p>
      </div>
      {step && <button onClick={onNext}>{step[1]} →</button>}
    </>
  );
}

function Ticket({ order, picture, move }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: order._id });
  return (
    <div ref={setNodeRef} {...listeners} className={'ticket movable' + (isDragging ? ' dragging' : '')}>
      <Card order={order} picture={picture} onNext={() => move(order._id, nextStep[order.status][0])} />
    </div>
  );
}

function Lane({ id, title, colour, count, children }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={'lane' + (isOver ? ' over' : '')} data-lane={id}>
      <h4><i style={{ background: colour }} />{title}<span>{count}</span></h4>
      {!count && <p className="label">Nothing here</p>}
      {children}
    </div>
  );
}

export default function LiveBoard({ orders, menu, patch }) {
  const [dragging, setDragging] = useState(null);
  const [moved, setMoved] = useState({}); // new status shown while the server saves
  const sensors = useSensors(
    // A small movement starts a mouse drag, so clicking the button still works.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On touch screens, press and hold, so swiping still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );
  const picture = (name) => photoUrl(menu.find((m) => m.name === name)?.image);
  const list = orders.map((o) => (moved[o._id] ? { ...o, status: moved[o._id] } : o));

  async function move(id, status) {
    if (list.find((o) => o._id === id)?.status === status) return;
    setMoved((m) => ({ ...m, [id]: status }));
    await patch(`/orders/${id}`, { status });
    setMoved(({ [id]: done, ...rest }) => rest);
  }
  const active = list.find((o) => o._id === dragging);

  return (
    <div className="cols"><div className="card">
      <div className="row"><h3>Live orders</h3><span className="label">Drag a card to move it (on phones, press and hold)</span></div>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={({ active }) => { setDragging(active.id); navigator.vibrate?.(30); }}
        onDragCancel={() => setDragging(null)}
        onDragEnd={({ active, over }) => { setDragging(null); if (over) move(active.id, over.id); }}
      >
        <div className="board">
          {lanes.map(([key, title, colour]) => {
            const cards = list.filter((o) => o.status === key);
            return (
              <Lane key={key} id={key} title={title} colour={colour} count={cards.length}>
                {cards.map((o) => <Ticket key={o._id} order={o} picture={picture} move={move} />)}
              </Lane>
            );
          })}
        </div>
        <DragOverlay>{active && <div className="ticket lifted"><Card order={active} picture={picture} /></div>}</DragOverlay>
      </DndContext>
    </div></div>
  );
}
