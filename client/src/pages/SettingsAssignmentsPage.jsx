import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faListCheck, faChevronLeft, faPen, faTrash, faPlus, faGripVertical, faRotate, faUsers,
} from '@fortawesome/free-solid-svg-icons';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  pointerWithin,
} from '@dnd-kit/core';
import { assignmentsApi } from '../api/assignments.api.js';
import Modal from '../components/shared/Modal.jsx';
import Avatar from '../components/shared/Avatar.jsx';
import LoadingSkeleton from '../components/shared/LoadingSkeleton.jsx';

const POOL_ID = 'pool';

/**
 * One assignment chip. Draggable by the whole card — these are short labels, so
 * a separate grip target would be most of the card anyway.
 */
function AssignmentCard({ assignment, onEdit, onDelete, dragging }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: assignment.id,
  });

  return (
    <div
      ref={setNodeRef}
      className={`group flex items-start gap-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 ${
        isDragging ? 'opacity-30' : ''
      } ${dragging ? 'shadow-lg' : ''}`}
    >
      <button
        {...attributes}
        {...listeners}
        className="flex-shrink-0 mt-0.5 cursor-grab active:cursor-grabbing text-gray-300 dark:text-gray-600 hover:text-gray-500 dark:hover:text-gray-400 touch-none"
        aria-label={`Drag ${assignment.name}`}
      >
        <FontAwesomeIcon icon={faGripVertical} />
      </button>

      {/* Name and badge stack: a kid column is narrow, and side-by-side the
          badge shrinks "Dishwasher" down to "D." */}
      <div className="flex-1 min-w-0">
        <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
          {assignment.name}
        </p>
        {assignment.rotation && assignment.rotation !== 'none' && (
          <span
            className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-50 dark:bg-brand-500/15 px-2 py-0.5 text-[11px] font-medium text-brand-600 dark:text-brand-300"
            title={assignment.rotation === 'weekly'
              ? 'Moves to the next kid every Sunday at midnight'
              : 'Moves to the next kid every night at midnight'}
          >
            <FontAwesomeIcon icon={faRotate} />
            {assignment.rotation}
          </span>
        )}
      </div>

      {!dragging && (
        <span className="flex-shrink-0 mt-0.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            onClick={() => onEdit(assignment)}
            className="w-6 h-6 flex items-center justify-center rounded text-gray-400 hover:text-brand-500"
            aria-label={`Edit ${assignment.name}`}
          >
            <FontAwesomeIcon icon={faPen} className="text-xs" />
          </button>
          <button
            onClick={() => onDelete(assignment)}
            className="w-6 h-6 flex items-center justify-center rounded text-gray-400 hover:text-red-500"
            aria-label={`Delete ${assignment.name}`}
          >
            <FontAwesomeIcon icon={faTrash} className="text-xs" />
          </button>
        </span>
      )}
    </div>
  );
}

/** A drop target: either the unassigned pool or one kid's column. */
function DropColumn({ id, title, subtitle, avatar, items, onEdit, onDelete, empty }) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`flex flex-col rounded-xl border-2 border-dashed p-3 transition-colors min-h-[10rem] ${
        isOver
          ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
          : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40'
      }`}
    >
      <div className="flex items-center gap-2 mb-3">
        {avatar}
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 dark:text-gray-100 truncate">{title}</p>
          <p className="text-xs text-gray-400 dark:text-gray-500">
            {subtitle ?? `${items.length} ${items.length === 1 ? 'assignment' : 'assignments'}`}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {items.map((a) => (
          <AssignmentCard key={a.id} assignment={a} onEdit={onEdit} onDelete={onDelete} />
        ))}
        {items.length === 0 && (
          <p className="text-xs text-gray-400 dark:text-gray-600 italic px-1 py-4 text-center">
            {empty}
          </p>
        )}
      </div>
    </div>
  );
}

export default function SettingsAssignmentsPage() {
  const navigate = useNavigate();
  const [assignments, setAssignments] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [editing, setEditing] = useState(null);
  const [rotationDraft, setRotationDraft] = useState('none');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [peopleOpen, setPeopleOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  // The roster comes back from the same call as the assignments, so the columns
  // and the People toggles can never disagree about who takes part.
  const fetchData = async () => {
    try {
      const { assignments: rows, members: roster } = await assignmentsApi.getAll();
      setAssignments(rows);
      setMembers(roster || []);
    } catch {
      setError('Failed to load assignments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const kids = members.filter((m) => m.enabled);
  const pool = assignments.filter((a) => a.user_id === null);
  const forKid = (kidId) => assignments.filter((a) => a.user_id === kidId);
  const active = assignments.find((a) => a.id === activeId) || null;

  const handleDragEnd = async ({ active: dragged, over }) => {
    setActiveId(null);
    if (!over) return;

    const id = dragged.id;
    const target = over.id === POOL_ID ? null : Number(over.id);
    const current = assignments.find((a) => a.id === id);
    if (!current || current.user_id === target) return;

    // Optimistic — the drop should feel instant; roll back if the write fails.
    const previous = assignments;
    setAssignments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, user_id: target } : a))
    );
    try {
      await assignmentsApi.assign(id, target);
    } catch {
      setAssignments(previous);
      setError('Failed to move that assignment.');
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const name = nameDraft.trim();
    if (!name) return;
    setSaving(true);
    try {
      const { assignment } = await assignmentsApi.create({ name });
      setAssignments((prev) => [...prev, assignment]);
      setNameDraft('');
      setAddOpen(false);
    } catch {
      setError('Failed to add that assignment.');
    } finally {
      setSaving(false);
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    const name = nameDraft.trim();
    if (!name || !editing) return;
    setSaving(true);
    try {
      const { assignment } = await assignmentsApi.update(editing.id, { name, rotation: rotationDraft });
      setAssignments((prev) => prev.map((a) => (a.id === assignment.id ? assignment : a)));
      setEditing(null);
      setNameDraft('');
    } catch {
      setError('Failed to rename that assignment.');
    } finally {
      setSaving(false);
    }
  };

  // In-app confirm rather than window.confirm(): browsers let the user tick
  // "prevent this page from creating additional dialogs", after which confirm()
  // silently returns false and the delete button looks broken. Some embedded
  // browsers suppress it outright.
  const toggleMember = async (member) => {
    const next = !member.enabled;
    setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, enabled: next } : m)));
    try {
      await assignmentsApi.setMember(member.id, next);
      // Switching someone off returns their assignments to the pool server-side.
      if (!next) await fetchData();
    } catch {
      setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, enabled: !next } : m)));
      setError('Failed to update who takes part.');
    }
  };

  const handleDelete = (assignment) => setDeleting(assignment);

  const confirmDelete = async () => {
    const assignment = deleting;
    if (!assignment) return;
    setDeleting(null);
    const previous = assignments;
    setAssignments((prev) => prev.filter((a) => a.id !== assignment.id));
    try {
      await assignmentsApi.remove(assignment.id);
    } catch {
      setAssignments(previous);
      setError('Failed to delete that assignment.');
    }
  };

  if (loading) return <LoadingSkeleton />;

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/settings')}
              className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              aria-label="Back"
            >
              <FontAwesomeIcon icon={faChevronLeft} />
            </button>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
              <FontAwesomeIcon icon={faListCheck} className="mr-2 text-brand-500" />
              Assignments
            </h1>
          </div>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5 ml-10">
            Chores a kid is in charge of. Drag one onto a kid to hand it over — it
            stays with them until you move it.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPeopleOpen(true)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm rounded-lg font-medium transition-colors"
          >
            <FontAwesomeIcon icon={faUsers} className="mr-2" />
            People
          </button>
          <button
            onClick={() => { setNameDraft(''); setAddOpen(true); }}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm rounded-lg font-medium transition-colors"
            aria-label="Add assignment"
          >
            <FontAwesomeIcon icon={faPlus} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-900/20 px-4 py-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={({ active: a }) => setActiveId(a.id)}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={handleDragEnd}
      >
        <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_1fr] items-start">
          <DropColumn
            id={POOL_ID}
            title="Unassigned"
            subtitle={`${pool.length} waiting`}
            items={pool}
            onEdit={(a) => { setEditing(a); setNameDraft(a.name); setRotationDraft(a.rotation || 'none'); }}
            onDelete={handleDelete}
            empty="Everything is handed out."
          />

          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {kids.map((k) => (
              <DropColumn
                key={k.id}
                id={k.id}
                title={k.name}
                avatar={<Avatar name={k.name} color={k.avatar_color} emoji={k.avatar_emoji} size="sm" />}
                items={forKid(k.id)}
                onEdit={(a) => { setEditing(a); setNameDraft(a.name); setRotationDraft(a.rotation || 'none'); }}
                onDelete={handleDelete}
                empty="Drop an assignment here."
              />
            ))}
            {kids.length === 0 && (
              <p className="text-sm text-gray-400 dark:text-gray-500">
                Nobody takes part yet — use People to add someone.
              </p>
            )}
          </div>
        </div>

        {/* Follows the cursor so the card is visible over whichever column you're aiming at. */}
        <DragOverlay>
          {active && <AssignmentCard assignment={active} dragging onEdit={() => {}} onDelete={() => {}} />}
        </DragOverlay>
      </DndContext>

      <Modal
        open={addOpen || !!editing}
        onClose={() => { setAddOpen(false); setEditing(null); setNameDraft(''); }}
        title={editing ? 'Edit assignment' : 'Add assignment'}
      >
        <form onSubmit={editing ? handleRename : handleAdd} className="space-y-4">
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            maxLength={200}
            placeholder="Dishwasher"
            className="w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-400"
          />

          {editing && (
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Hand off to the next kid
              </p>
              <div className="flex gap-2">
                {[
                  { value: 'none', label: 'Stays put' },
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekly', label: 'Weekly' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRotationDraft(opt.value)}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border font-medium transition-colors ${
                      rotationDraft === opt.value
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-600 dark:text-brand-300'
                        : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-2">
                {rotationDraft === 'none'
                  ? 'Stays with whoever has it until you drag it somewhere else.'
                  : rotationDraft === 'daily'
                    ? 'Moves to the next kid every night at midnight, in the order set on Family & Chores.'
                    : 'Moves to the next kid every Sunday at midnight, in the order set on Family & Chores.'}
                {rotationDraft !== 'none' && editing.user_id === null && (
                  <span className="block mt-1 text-amber-600 dark:text-amber-400">
                    Nothing happens while it sits in Unassigned — drop it on a kid to start the rotation.
                  </span>
                )}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => { setAddOpen(false); setEditing(null); setNameDraft(''); }}
              className="px-4 py-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!nameDraft.trim() || saving}
              className="px-4 py-2 rounded-lg bg-brand-500 text-white font-medium hover:bg-brand-600 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editing ? 'Save' : 'Add'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={peopleOpen}
        onClose={() => setPeopleOpen(false)}
        title="Who takes part?"
      >
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
          Only these people get a column, and only they are in the rotation order.
        </p>
        <div className="space-y-1">
          {members.map((m) => (
            <label
              key={m.id}
              className="flex items-center gap-3 rounded-lg px-2 py-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              <input
                type="checkbox"
                checked={!!m.enabled}
                onChange={() => toggleMember(m)}
                className="w-4 h-4 accent-brand-500"
              />
              <Avatar name={m.name} color={m.avatar_color} emoji={m.avatar_emoji} size="sm" />
              <span className="flex-1 min-w-0 truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                {m.name}
              </span>
              {m.role === 'parent' && (
                <span className="text-xs text-gray-400 dark:text-gray-500">grown-up</span>
              )}
            </label>
          ))}
        </div>
        <div className="flex justify-end mt-4">
          <button
            type="button"
            onClick={() => setPeopleOpen(false)}
            className="px-4 py-2 rounded-lg bg-brand-500 text-white font-medium hover:bg-brand-600"
          >
            Done
          </button>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete assignment?"
      >
        <p className="text-sm text-gray-600 dark:text-gray-300">
          <span className="font-medium text-gray-900 dark:text-gray-100">{deleting?.name}</span>
          {' '}will be removed from the list
          {deleting?.user_id ? ' and from whoever currently has it' : ''}.
        </p>
        <div className="flex justify-end gap-2 mt-4">
          <button
            type="button"
            onClick={() => setDeleting(null)}
            className="px-4 py-2 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            className="px-4 py-2 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
