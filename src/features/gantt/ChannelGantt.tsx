import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { CaretLeft, CaretRight, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { AsterApiClient, AsterApiError } from "../auth/api";
import type { ChannelTask, CreateChannelTaskRequest, UpdateChannelTaskRequest } from "../auth/types";
import { dateDay, displayDay, fromDay, mondayOf, timelineBar, todayDay } from "./dates";
import "./gantt.css";

const statusLabels = { TODO: "未着手", IN_PROGRESS: "進行中", DONE: "完了" } as const;
type Draft = CreateChannelTaskRequest;
type TaskUpdate = (tasks: ChannelTask[]) => ChannelTask[];
const api = new AsterApiClient();

const demoTasks = new Map<string, ChannelTask[]>();
function readDemo(channelId: string): ChannelTask[] {
  if (!demoTasks.has(channelId)) {
    const today = todayDay();
    demoTasks.set(channelId, [
      { id: "demo-1", channel_id: channelId, created_by: "demo", can_edit: true, title: "要件を整理", start_date: fromDay(today - 2), end_date: fromDay(today), status: "DONE" },
      { id: "demo-2", channel_id: channelId, created_by: "demo", can_edit: true, title: "最初の実装", start_date: fromDay(today), end_date: fromDay(today + 4), status: "IN_PROGRESS" },
      { id: "demo-3", channel_id: channelId, created_by: "demo", can_edit: true, title: "動作確認", start_date: fromDay(today + 5), end_date: fromDay(today + 7), status: "TODO" },
    ]);
  }
  return demoTasks.get(channelId) ?? [];
}

type Props = {
  channelId: string;
  accessToken: string | null;
  demo: boolean;
};

function requestError(error: unknown, load: boolean): string {
  if (error instanceof AsterApiError && error.status === 404) return load ? "このチャンネルでガントを利用できません。サーバーの対応状況をご確認ください。" : "タスクが見つかりません。別のメンバーが変更した可能性があります。";
  if (error instanceof AsterApiError && error.status === 403) return "この操作を行う権限がありません。";
  if (error instanceof AsterApiError && error.status === 401) return "認証に失敗しました。再ログインしてお試しください。";
  return load ? "タスクを読み込めませんでした。" : "タスクを保存・削除できませんでした。";
}

export function ChannelGantt({ channelId, accessToken, demo }: Props) {
  const [tasks, setTasks] = useState<ChannelTask[]>(() => demo ? readDemo(channelId) : []);
  const [start, setStart] = useState(() => mondayOf(todayDay()));
  const [days, setDays] = useState(14);
  const [canCreate, setCanCreate] = useState(demo);
  const [loading, setLoading] = useState(!demo);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<ChannelTask | null>(null);
  const [deleting, setDeleting] = useState<ChannelTask | null>(null);
  const mutation = useRef(false);
  const revision = useRef(0);
  const titleInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async (showLoading = false) => {
    if (demo || !accessToken || mutation.current) return;
    const sequence = ++revision.current;
    if (showLoading) setLoading(true);
    try {
      const result = await api.listChannelTasks(channelId, accessToken);
      if (sequence === revision.current) {
        setTasks(result.tasks);
        setCanCreate(result.can_create);
        setLoadError("");
      }
    } catch (error) {
      if (sequence === revision.current) {
        setLoadError(requestError(error, true));
        if (error instanceof AsterApiError && [401, 403, 404].includes(error.status)) {
          setTasks([]);
          setCanCreate(false);
          setEditing(null);
          setDeleting(null);
          setDraft(null);
        }
      }
    } finally {
      if (sequence === revision.current) setLoading(false);
    }
  }, [accessToken, channelId, demo]);

  useEffect(() => {
    void refresh(true);
    const onFocus = () => void refresh();
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 15_000);
    window.addEventListener("focus", onFocus);
    return () => {
      ++revision.current;
      window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  const editingOpen = draft !== null;
  useEffect(() => {
    if (editingOpen) titleInput.current?.focus();
  }, [editingOpen]);

  const canEdit = (task: ChannelTask) => !loadError && tasks.some(({ id, can_edit }) => id === task.id && can_edit);
  const resetEditor = () => {
    setDraft(null);
    setEditing(null);
    setDeleting(null);
    setSaveError("");
  };

  function add() {
    resetEditor();
    const day = todayDay();
    const first = day >= start && day < start + days ? day : start;
    setDraft({ title: "", start_date: fromDay(first), end_date: fromDay(first), status: "TODO" });
  }

  function edit(task: ChannelTask) {
    resetEditor();
    setEditing(task);
    setDraft({ title: task.title, start_date: task.start_date, end_date: task.end_date, status: task.status });
  }

  async function changeTasks(updateDemo: () => TaskUpdate, updateShared: (token: string) => Promise<TaskUpdate>) {
    if (mutation.current || (!demo && !accessToken)) return;
    mutation.current = true;
    ++revision.current;
    setLoading(false);
    setSaving(true);
    setSaveError("");
    try {
      if (demo) {
        const next = updateDemo()(readDemo(channelId));
        demoTasks.set(channelId, next);
        setTasks(next);
      } else {
        const apply = await updateShared(accessToken!);
        setTasks(apply);
      }
      resetEditor();
    } catch (error) {
      setSaveError(requestError(error, false));
    } finally {
      mutation.current = false;
      setSaving(false);
      void refresh();
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || loadError || (editing ? !canEdit(editing) : !canCreate)) return;
    const title = draft.title.trim();
    const left = dateDay(draft.start_date);
    const right = dateDay(draft.end_date);
    if (!title || [...title].length > 120 || left === null || right === null || left > right) {
      setSaveError("タスク名（1〜120文字）と、開始日以降の終了日を入力してください。");
      return;
    }
    const payload = { ...draft, title };
    const patch: UpdateChannelTaskRequest = editing ? {
      ...(payload.title !== editing.title && { title: payload.title }),
      ...(payload.start_date !== editing.start_date && { start_date: payload.start_date }),
      ...(payload.end_date !== editing.end_date && { end_date: payload.end_date }),
      ...(payload.status !== editing.status && { status: payload.status }),
    } : {};
    if (editing && Object.keys(patch).length === 0) {
      resetEditor();
      return;
    }
    const apply = (task: ChannelTask): TaskUpdate => (items) => [...items.filter(({ id }) => id !== task.id), task];
    void changeTasks(() => apply({
      ...payload, id: editing?.id ?? `demo-${crypto.randomUUID()}`, channel_id: channelId, created_by: "demo", can_edit: true,
    }), async (token) => apply(editing
      ? await api.updateChannelTask(channelId, editing.id, patch, token)
      : await api.createChannelTask(channelId, payload, token)));
  }

  function remove(task: ChannelTask) {
    if (!canEdit(task)) return;
    const filter = (items: ChannelTask[]) => items.filter(({ id }) => id !== task.id);
    void changeTasks(() => filter, async (token) => {
      await api.deleteChannelTask(channelId, task.id, token);
      return filter;
    });
  }

  const today = todayDay();
  const visibleDays = Array.from({ length: days }, (_, index) => start + index);
  const rows = [...tasks].sort((a, b) => a.start_date.localeCompare(b.start_date) || a.title.localeCompare(b.title, "ja"));
  const outside = rows.filter((task) => !timelineBar(task.start_date, task.end_date, start, days)).length;

  return (
    <section className="channel-gantt" aria-label="チャンネルのガントチャート">
      <div className="channel-gantt__head">
        <div>
          <h2>ガントチャート</h2>
          <p>{demo ? "デモ用データ。この端末の試用中だけ表示され、他の人には共有されません。" : "チャンネル内で共有するタスクと予定"}</p>
        </div>
        {canCreate && <button type="button" className="dialog-button dialog-button--primary" onClick={add} disabled={saving || loading || Boolean(loadError)}><Plus size={16} /> タスクを追加</button>}
      </div>
      <div className="channel-gantt__tools">
        <button type="button" className="icon-button" onClick={() => setStart(start - days)} aria-label="前の期間"><CaretLeft size={17} /></button>
        <span>{displayDay(start)} 〜 {displayDay(start + days - 1)}</span>
        <button type="button" className="icon-button" onClick={() => setStart(start + days)} aria-label="次の期間"><CaretRight size={17} /></button>
        <button type="button" className="dialog-button" onClick={() => setStart(mondayOf(todayDay()))}>今日</button>
        <select aria-label="表示期間" value={days} onChange={(event) => setDays(Number(event.target.value))}>
          <option value={7}>1週間</option><option value={14}>2週間</option><option value={28}>4週間</option>
        </select>
        {!demo && <button type="button" className="dialog-button" onClick={() => void refresh(true)} disabled={loading || saving}>再読み込み</button>}
      </div>
      {loadError && <p role="alert" className="channel-gantt__error">{loadError}</p>}
      {loading && <p role="status">タスクを読み込み中…</p>}
      {saveError && <p role="alert" className="channel-gantt__error">{saveError}</p>}
      {draft && <form className="channel-gantt__editor" onSubmit={save}>
        <h3>{editing ? "タスクを編集" : "タスクを追加"}</h3>
        <label className="dialog-field channel-gantt__title"><span>タスク名</span><input ref={titleInput} required value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={saving} /></label>
        <label className="dialog-field"><span>開始日</span><input type="date" required value={draft.start_date} onChange={(event) => setDraft({ ...draft, start_date: event.target.value })} disabled={saving} /></label>
        <label className="dialog-field"><span>終了日</span><input type="date" required min={draft.start_date} value={draft.end_date} onChange={(event) => setDraft({ ...draft, end_date: event.target.value })} disabled={saving} /></label>
        <label className="dialog-field"><span>ステータス</span><select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as Draft["status"] })} disabled={saving}>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="dialog-actions"><button type="submit" className="dialog-button dialog-button--primary" disabled={saving || Boolean(loadError) || (editing ? !canEdit(editing) : !canCreate)}>{saving ? "保存中…" : "保存"}</button><button type="button" className="dialog-button" onClick={resetEditor} disabled={saving}>キャンセル</button></div>
      </form>}
      {deleting && <div className="channel-gantt__confirm" role="group" aria-label="タスク削除の確認">
        <span>「{deleting.title}」を削除しますか？</span>
        <button type="button" className="dialog-button dialog-button--danger" disabled={saving || !canEdit(deleting)} onClick={() => remove(deleting)}>削除する</button>
        <button type="button" className="dialog-button" disabled={saving} onClick={resetEditor}>キャンセル</button>
      </div>}
      {!loading && !loadError && rows.length === 0 && <p className="channel-gantt__empty">このチャンネルにはまだタスクがありません。</p>}
      {rows.length > 0 && <div className="channel-gantt__scroll" tabIndex={0} aria-label="ガントのタイムライン。横にスクロールできます。">
        <div className="channel-gantt__grid" style={{ "--gantt-days": days } as CSSProperties}>
          <div className="channel-gantt__row channel-gantt__row--head" aria-hidden="true">
            <span>タスク</span><div className="channel-gantt__track">{visibleDays.map((day) => <span key={day} className={day === today ? "is-today" : ""}>{displayDay(day)}</span>)}</div>
          </div>
          {rows.map((task) => {
            const bar = timelineBar(task.start_date, task.end_date, start, days);
            return <div className="channel-gantt__row" key={task.id}>
              <div className="channel-gantt__task">
                <div><strong>{task.title}</strong><small>{task.start_date} 〜 {task.end_date} · {statusLabels[task.status]}</small></div>
                {!loadError && task.can_edit && <div className="channel-gantt__task-actions">
                  <button type="button" className="icon-button" aria-label={`${task.title}を編集`} title="編集" onClick={() => edit(task)} disabled={saving}><PencilSimple size={15} /></button>
                  <button type="button" className="icon-button" aria-label={`${task.title}を削除`} title="削除" onClick={() => { resetEditor(); setDeleting(task); }} disabled={saving}><Trash size={15} /></button>
                </div>}
              </div>
              <div className="channel-gantt__track" aria-hidden="true">{bar && <span className={`channel-gantt__bar is-${task.status.toLowerCase()}`} style={{ gridColumn: `${bar.column} / span ${bar.span}` }} title={task.title}>{task.title}</span>}</div>
            </div>;
          })}
        </div>
      </div>}
      {outside > 0 && <p className="channel-gantt__empty">表示期間外のタスク: {outside}件</p>}
    </section>
  );
}
