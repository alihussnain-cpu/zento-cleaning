import { useEffect, useState } from "react";

export type WorkforceRequest = (
  path: string,
  method?: string,
  body?: object,
) => Promise<any>;
type Item = { id: string; createdAt: string; data: Record<string, string> };
type Person = { id: string; name: string };

export function WorkforcePanel({
  view,
  request,
  worker,
  userId,
}: {
  view: "messages" | "locations" | "resources";
  request: WorkforceRequest;
  worker: boolean;
  userId: string;
}) {
  const [messages, setMessages] = useState<Item[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [locations, setLocations] = useState<
    {
      staffId: string;
      name: string;
      latitude: number;
      longitude: number;
      updatedAt: string;
    }[]
  >([]);
  const [resources, setResources] = useState<Record<string, Item[]>>({});
  const [recipient, setRecipient] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        if (view === "messages") {
          const [inbox, directory] = await Promise.all([
            request("/workforce/messages"),
            request("/workforce/office"),
          ]);
          if (active) {
            setMessages(inbox);
            setPeople(directory);
          }
        } else if (view === "locations") {
          const positions = await request("/workforce/locations");
          if (active) setLocations(positions);
        } else {
          const result = await Promise.all(
            ["availability", "time-off", "training", "staff-documents"].map(
              async (type) => [type, await request("/records/" + type)],
            ),
          );
          if (active) setResources(Object.fromEntries(result));
        }
        if (active) setError("");
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [view, userId]);

  async function submit(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel workforce-panel">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {view === "messages" && (
        <>
          <h3>Team messages</h3>
          <form
            className="workforce-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit(async () => {
                await request("/workforce/messages", "POST", {
                  recipient,
                  text,
                });
                setText("");
                setMessages(await request("/workforce/messages"));
              });
            }}
          >
            <label>
              Send to
              <select
                required
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
              >
                <option value="">Select recipient</option>
                {!worker && <option value="all">Company announcement</option>}
                {people.map((person) => (
                  <option value={person.id} key={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Message
              <textarea
                required
                rows={3}
                maxLength={1500}
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            <button className="primary" disabled={busy}>
              Send message
            </button>
          </form>
          {!messages.length && <p>No messages yet.</p>}
          {messages.map((message) => (
            <article className="workforce-entry" key={message.id}>
              <div>
                <strong>
                  {message.data.senderId === userId
                    ? "You"
                    : message.data.sender}
                </strong>
                <small>
                  {message.data.recipient === "all"
                    ? "Company announcement"
                    : message.data.recipient.startsWith("site:")
                      ? message.data.recipientName
                      : "Direct message"}{" "}
                  · {new Date(message.createdAt).toLocaleString()}
                </small>
              </div>
              <p>{message.data.text}</p>
            </article>
          ))}
        </>
      )}
      {view === "locations" && (
        <>
          <h3>On-shift worker locations</h3>
          <p>Shows location updates received in the last five minutes.</p>
          {!locations.length && (
            <div className="empty">
              No recent locations from workers on shift.
            </div>
          )}
          {locations.map((position) => (
            <div
              className="workforce-entry location-entry"
              key={position.staffId}
            >
              <div>
                <strong>{position.name}</strong>
                <small>
                  Updated {new Date(position.updatedAt).toLocaleTimeString()}
                </small>
              </div>
              <a
                className="secondary"
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(
                    position.latitude + "," + position.longitude,
                  )
                }
              >
                Open map
              </a>
            </div>
          ))}
        </>
      )}
      {view === "resources" && (
        <>
          <h3>Availability and time off</h3>
          <form
            className="workforce-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const { type, ...data } = Object.fromEntries(new FormData(form));
              void submit(async () => {
                await request("/records/" + type, "POST", data);
                setResources((current) => ({ ...current, [String(type)]: [] }));
                const latest = await request("/records/" + type);
                setResources((current) => ({
                  ...current,
                  [String(type)]: latest,
                }));
                form.reset();
              });
            }}
          >
            <label>
              Request
              <select name="type">
                <option value="availability">Availability</option>
                <option value="time-off">Time off</option>
              </select>
            </label>
            <label>
              From
              <input name="startDate" type="date" required />
            </label>
            <label>
              Through
              <input name="endDate" type="date" required />
            </label>
            <label>
              Notes
              <textarea name="notes" rows={2} maxLength={700} />
            </label>
            <button className="primary" disabled={busy}>
              Submit request
            </button>
          </form>
          {[
            ...(resources.availability || []),
            ...(resources["time-off"] || []),
          ].map((row) => (
            <article className="workforce-entry" key={row.id}>
              <strong>
                {row.data.startDate} – {row.data.endDate}
              </strong>
              <small>{row.data.status}</small>
              {row.data.notes && <p>{row.data.notes}</p>}
            </article>
          ))}
          {(["training", "staff-documents"] as const).map((type) => (
            <div className="workforce-resources" key={type}>
              <h3>
                {type === "training" ? "Assigned training" : "My documents"}
              </h3>
              {!resources[type]?.length && <p>No records assigned.</p>}
              {(resources[type] || []).map((row) => (
                <article className="workforce-entry" key={row.id}>
                  <strong>{row.data.title}</strong>
                  {row.data.endDate && (
                    <small>
                      {type === "training" ? "Due " : "Expires "}
                      {row.data.endDate}
                    </small>
                  )}
                  {row.data.notes && <p>{row.data.notes}</p>}
                  {/^https?:\/\//i.test(row.data.link || "") && (
                    <a target="_blank" rel="noreferrer" href={row.data.link}>
                      Open resource
                    </a>
                  )}
                  {type === "training" &&
                    (row.data.status === "Completed" ? (
                      <small>Completed</small>
                    ) : (
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() =>
                          void submit(async () => {
                            await request(
                              "/training/" + row.id + "/complete",
                              "PATCH",
                              {},
                            );
                            const latest = await request("/records/training");
                            setResources((current) => ({
                              ...current,
                              training: latest,
                            }));
                          })
                        }
                      >
                        Mark training complete
                      </button>
                    ))}
                </article>
              ))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
