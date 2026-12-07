/**
 * The database's types. `supabase.ts` beside this file is generated from the schema (`npm run db:types`, after a core
 * migration lands): don't edit it by hand. Import from here:
 *
 *   import type { Db, Tables, TablesInsert, TablesUpdate } from '@/core/types/database'
 *   Tables<'projects'>            a row of projects, every column with its type
 *   TablesInsert<'deliverables'>  what an insert takes (columns with a default may be left out)
 *   TablesUpdate<'stays'>         what an update takes
 *
 * A text column with a check constraint (a stay's stage, a task's status) is `string` here: keep its own union where
 * the code needs one and cast at the read (`r.status as QuestionRow['status']`). A jsonb column is `Json`: say its shape
 * where it's read (`row.answers as StayAnswers`).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './supabase'
export type { Database, Json, Tables, TablesInsert, TablesUpdate } from './supabase'

/** A Supabase client that knows the schema: what core/lib/supabase's createClient and createServiceClient return.
 *  Take a `Db`, not a bare `SupabaseClient`, so a query's rows have their columns' types and need no cast */
export type Db = SupabaseClient<Database>

/** A client without the schema, only for code whose tables and columns are data, not code: the assistant's Do and its
 *  undo (`modules/assistant/lib/do-*`). Write `(db as UntypedDb).from(table)` there and nowhere else */
export type UntypedDb = SupabaseClient
