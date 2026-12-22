"use client";

import { useSession } from "next-auth/react";
import { useState } from "react";
import { Button, Card, Input, Label, PageHeader } from "~/components/ui";
import { api } from "~/trpc/react";

export default function AdminPage() {
  const { data: session } = useSession();
  const rooms = api.room.adminListRooms.useQuery(undefined, {
    enabled: session?.user?.role === "ADMIN",
  });
  const types = api.room.listTypes.useQuery(undefined, {
    enabled: session?.user?.role === "ADMIN",
  });
  const createRoom = api.room.adminCreateRoom.useMutation({ onSuccess: () => rooms.refetch() });
  const upsertType = api.room.adminUpsertRoomType.useMutation({ onSuccess: () => types.refetch() });
  const upsertRate = api.room.adminUpsertRate.useMutation();
  const [reportRange, setReportRange] = useState({
    start: new Date(new Date().setDate(1)).toISOString().slice(0, 10),
    end: new Date().toISOString().slice(0, 10),
  });
  const report = api.report.occupancyRevenue.useQuery(
    {
      start: new Date(reportRange.start),
      end: new Date(reportRange.end),
      save: true,
    },
    { enabled: false },
  );
  const [roomForm, setRoomForm] = useState({ roomNumber: "", floor: 1, roomTypeId: 1 });
  const [typeForm, setTypeForm] = useState({ name: "", description: "", capacity: 2 });
  const [rateForm, setRateForm] = useState({ roomTypeId: 1, nightlyPrice: 100, validFrom: "" });

  if (session?.user?.role !== "ADMIN") {
    return <Card>Administrator access required.</Card>;
  }

  return (
    <div className="space-y-10">
      <PageHeader title="Hotel administration" subtitle="Rooms, rates, and reports" />

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-lg">Add room</h2>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              createRoom.mutate(roomForm);
            }}
          >
            <Input
              placeholder="Room number"
              value={roomForm.roomNumber}
              onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
            />
            <Input
              type="number"
              value={roomForm.floor}
              onChange={(e) => setRoomForm({ ...roomForm, floor: parseInt(e.target.value, 10) })}
            />
            <select
              className="w-full rounded-lg border px-3 py-2"
              value={roomForm.roomTypeId}
              onChange={(e) => setRoomForm({ ...roomForm, roomTypeId: parseInt(e.target.value, 10) })}
            >
              {types.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <Button type="submit">Create room</Button>
          </form>
        </Card>

        <Card>
          <h2 className="font-display text-lg">Room type</h2>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              upsertType.mutate(typeForm);
            }}
          >
            <Input
              placeholder="Name"
              value={typeForm.name}
              onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
            />
            <Input
              placeholder="Description"
              value={typeForm.description}
              onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
            />
            <Input
              type="number"
              value={typeForm.capacity}
              onChange={(e) => setTypeForm({ ...typeForm, capacity: parseInt(e.target.value, 10) })}
            />
            <Button type="submit">Save type</Button>
          </form>
        </Card>
      </section>

      <Card>
        <h2 className="font-display text-lg">Set rate</h2>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            upsertRate.mutate({
              ...rateForm,
              validFrom: new Date(rateForm.validFrom || Date.now()),
            });
          }}
        >
          <select
            value={rateForm.roomTypeId}
            onChange={(e) => setRateForm({ ...rateForm, roomTypeId: parseInt(e.target.value, 10) })}
          >
            {types.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Input
            type="number"
            step="0.01"
            value={rateForm.nightlyPrice}
            onChange={(e) => setRateForm({ ...rateForm, nightlyPrice: parseFloat(e.target.value) })}
          />
          <Input
            type="date"
            value={rateForm.validFrom}
            onChange={(e) => setRateForm({ ...rateForm, validFrom: e.target.value })}
          />
          <Button type="submit">Add rate</Button>
        </form>
      </Card>

      <Card>
        <h2 className="font-display text-lg">Occupancy & revenue</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Input
            type="date"
            value={reportRange.start}
            onChange={(e) => setReportRange({ ...reportRange, start: e.target.value })}
          />
          <Input
            type="date"
            value={reportRange.end}
            onChange={(e) => setReportRange({ ...reportRange, end: e.target.value })}
          />
          <Button type="button" onClick={() => report.refetch()}>
            Run report
          </Button>
        </div>
        {report.data ? (
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-brand-500">Occupancy</dt>
              <dd className="text-lg font-semibold">{report.data.occupancyRate}%</dd>
            </div>
            <div>
              <dt className="text-brand-500">Revenue</dt>
              <dd className="text-lg font-semibold">${report.data.totalRevenue}</dd>
            </div>
            <div>
              <dt className="text-brand-500">ADR</dt>
              <dd>${report.data.adr}</dd>
            </div>
            <div>
              <dt className="text-brand-500">RevPAR</dt>
              <dd>${report.data.revpar}</dd>
            </div>
          </dl>
        ) : null}
      </Card>

      <Card>
        <h2 className="mb-4 font-display text-lg">Inventory ({rooms.data?.length ?? 0})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-brand-500">
              <tr>
                <th className="py-2">Room</th>
                <th>Type</th>
                <th>Status</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {rooms.data?.map((r) => (
                <tr key={r.id} className="border-t border-brand-100">
                  <td className="py-2">{r.roomNumber}</td>
                  <td>{r.roomType.name}</td>
                  <td>{r.status}</td>
                  <td>{r.active ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}