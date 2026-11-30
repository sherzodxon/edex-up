'use client';

import { roomCreateSchema, roomUpdateSchema, uz, type Room } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';

const f = uz.fields;

export default function RoomsPage() {
  return (
    <CrudPage<Room>
      title={uz.nav.rooms}
      createLabel={uz.admin.newRoom}
      endpoint="/admin/rooms"
      fields={[
        { name: 'name', label: f.name },
        { name: 'capacity', label: f.capacity, type: 'number' },
      ]}
      createSchema={roomCreateSchema}
      updateSchema={roomUpdateSchema}
      toForm={(r) => ({ name: r.name, capacity: String(r.capacity) })}
      columns={[
        { label: f.name, render: (r) => <span className="font-medium">{r.name}</span> },
        { label: f.capacity, render: (r) => r.capacity },
      ]}
    />
  );
}
