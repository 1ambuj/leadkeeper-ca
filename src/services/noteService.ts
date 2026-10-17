import { Note } from '../types';
import { INITIAL_NOTES } from '../data/seedData';
import { getItemAsync, setItemAsync } from './storageHelper';
import { toUTCISOString } from '../utils/dateUtils';

const NOTES_STORAGE_KEY = 'ssa_notes_v2';

export async function getNotes(): Promise<Note[]> {
  return getItemAsync<Note[]>(NOTES_STORAGE_KEY, INITIAL_NOTES);
}

export async function getNotesByLeadId(leadId: string): Promise<Note[]> {
  const notes = await getNotes();
  return notes
    .filter((n) => n.leadId === leadId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Rule GR-03: Notes can never be deleted or modified; history is permanent.
 */
export async function createNote(
  data: Omit<Note, 'id' | 'createdAt'> & { id?: string }
): Promise<Note> {
  const notes = await getNotes();
  const nowIso = toUTCISOString();

  const newNote: Note = {
    ...data,
    id: data.id || crypto.randomUUID(),
    createdAt: nowIso,
  };

  const updated = [newNote, ...notes];
  await setItemAsync<Note[]>(NOTES_STORAGE_KEY, updated);
  return newNote;
}

export async function resetNotes(): Promise<Note[]> {
  return setItemAsync<Note[]>(NOTES_STORAGE_KEY, INITIAL_NOTES);
}
