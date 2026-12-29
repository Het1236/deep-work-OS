// Simplified app-level types derived from Supabase schema

export type Profile = {
  id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  level: number
  xp_total: number
  streak_current: number
  streak_max: number
  identity_statement: string | null
  personality_type: string | null
  deep_work_baseline: number
  group_id: string | null
  created_at: string
}

export type DeepWorkSession = {
  id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_minutes: number | null
  intensity_score: number | null
  quality_score: number | null
  task_id: string | null
  notes: string | null
  session_date: string | null
  deep_work_pct: number  // 0–100: slider percentage of deep work
  created_at: string
}

export type Habit = {
  id: string
  user_id: string
  name: string
  category: string | null
  time_of_day: 'morning' | 'afternoon' | 'evening' | 'anytime'
  identity_tag: string | null
  is_active: boolean
  sort_order: number
  created_at: string
}

export type HabitLog = {
  id: string
  habit_id: string
  user_id: string
  log_date: string
  completed: boolean
  note: string | null
}

export type Goal = {
  id: string
  user_id: string
  title: string
  problem: string | null
  solution: string | null
  ai_solution: string | null
  status: 'aspirational' | 'developing' | 'integrated'
  is_domino_goal: boolean
  is_wig: boolean
  target_date: string | null
  progress_pct: number
  life_area: string | null
  created_at: string
}

export type Project = {
  id: string
  user_id: string
  goal_id: string | null
  title: string
  description: string | null
  status: 'active' | 'upcoming' | 'done' | 'archived' | 'someday'
  ice_impact: number | null
  ice_confidence: number | null
  ice_ease: number | null
  ice_score: number | null
  target_date?: string | null
  // GTD Natural Planning (the why / the what-done-looks-like / the parameters)
  purpose?: string | null
  vision?: string | null
  principles?: string | null
  area_id?: string | null   // Horizon 2 link → areas_of_focus
  created_at: string
  tasks?: Task[]
}

// GTD organizing buckets — kept pristinely distinct (one agreement type each).
export type GtdBucket =
  | 'inbox'         // captured, not yet clarified
  | 'next_action'   // a single physical next action, ready to do
  | 'waiting_for'   // delegated / blocked, awaiting someone else
  | 'calendar'      // time-fixed (has scheduled_date)
  | 'someday'       // someday/maybe — not committed yet
  | 'reference'     // non-actionable info worth keeping
  | 'trash'         // discarded (soft)

export type Task = {
  id: string
  user_id: string
  project_id: string | null
  title: string
  description: string | null
  status: 'todo' | 'in_progress' | 'done'
  drip_category: 'draining' | 'recharging' | 'investing' | 'producing' | null
  energy_level: 'high' | 'low' | null
  priority: number
  scheduled_date: string | null
  completed_at: string | null
  // GTD fields
  gtd_bucket: GtdBucket
  context_id: string | null
  waiting_for_who: string | null
  waiting_since: string | null
  time_estimate_minutes: number | null
  reminder_at: string | null
  reminder_sent: boolean
  created_at: string
  scheduled_time?: string | null
  // Set on college work only.
  college_kind?: CollegeKind | null
  course?: string | null
  gcal_id?: string | null
}

export type CollegeKind = 'exam' | 'quiz' | 'assignment' | 'project'

export type GtdContext = {
  id: string
  user_id: string
  name: string
  emoji: string | null
  sort: number
  created_at: string
}

export type AreaOfFocus = {
  id: string
  user_id: string
  name: string
  description: string | null
  kind: 'personal' | 'professional'
  sort: number
  created_at: string
}

export type NotificationSettings = {
  user_id: string
  timezone: string
  morning_agenda: boolean
  morning_hour: number
  inbox_nudge: boolean
  weekly_review: boolean
  weekly_review_dow: number   // 0 = Sunday
  weekly_review_hour: number
  waiting_followup: boolean
  waiting_followup_days: number
  evening_checkin?: boolean
  last_evening_sent?: string | null
  last_morning_sent?: string | null
  last_weekly_sent?: string | null
  updated_at: string
}

export type JournalEntry = {
  id: string
  user_id: string
  entry_type: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  entry_date: string
  gratitude_1: string | null
  gratitude_2: string | null
  gratitude_3: string | null
  energy_score: number | null
  deep_work_hours: number | null
  wins: string | null
  next_day_start: string | null
  shutdown_done: boolean
  habit_pct: number | null
  reflection: string | null
  improvements: string | null
  created_at: string
}

export type TimeBlock = {
  id: string
  user_id: string
  title: string
  block_type: 'deep_work' | 'wig' | 'distraction_break' | 'personal' | 'meeting'
  start_time: string
  end_time: string
  is_recurring: boolean
  recurrence_rule: string | null
  task_id: string | null
  goal_id: string | null
  color: string | null
  created_at: string
}

export type Note = {
  id: string
  user_id: string
  title: string
  content: string
  note_type: 'scratchpad' | 'blueprint'
  created_at: string
  updated_at: string
}

export type PlannerBlock = {
  id: string
  user_id: string
  block_date: string
  start_slot: number   // 0–47 (30-min slots from 00:00)
  end_slot: number     // 1–48 (exclusive end)
  title: string
  task_id: string | null
  project_id: string | null
  block_type: 'deep_work' | 'wig' | 'break' | 'personal' | 'meeting'
  color: string | null
  created_at: string
}

export type Achievement = {
  id: string
  user_id: string
  badge_key: string
  earned_at: string
}

export type XPEvent = {
  id: string
  user_id: string
  event_type: string
  xp_awarded: number
  metadata: Record<string, unknown> | null
  created_at: string
}

export type Group = {
  id: string
  name: string
  invite_code: string
  created_by: string | null
  professor_email: string | null
}

// Dashboard computed stats
export type DashboardStats = {
  todayMinutes: number
  weekMinutes: number
  avgIntensity: number
  currentStreak: number
  weeklyData: { day: string; minutes: number }[]
}

// Extended scoreboard stats
export type ScoreboardData = {
  // Weekly bar chart data (deep vs shallow per day)
  weeklyChart: { day: string; date: string; deepMin: number; shallowMin: number }[]
  // 30-day trend line
  trendLine: { date: string; hours: number }[]
  // Stat cards
  peakVelocity: number      // best day's hours
  deepWorkRatio: number     // percentage (0–100)
  avgIntensity: number
  totalHoursWeek: number
  totalHoursMonth: number
  sessionsCount: number
  // Session history
  sessions: DeepWorkSession[]
}

// ─── Finance / Budget ─────────────────────────
export type FinanceAccount = {
  id: string
  user_id: string
  name: string
  type: 'cash' | 'bank' | 'upi' | 'wallet' | 'other'
  opening_balance: number
  icon: string | null
  color: string | null
  is_active: boolean
  sort_order: number
  account_last4?: string | null
  created_at: string
}

export type ExpenseScope = 'self' | 'family'

export type FinanceCategory = {
  id: string
  user_id: string
  name: string
  kind: 'income' | 'expense'
  icon: string | null
  color: string | null
  monthly_budget: number | null
  default_scope: ExpenseScope
  sort_order: number
  is_archived: boolean
  created_at: string
}

export type Transaction = {
  id: string
  user_id: string
  type: 'income' | 'expense' | 'transfer' | 'lend' | 'borrow' | 'repayment'
  amount: number
  category_id: string | null
  account_id: string | null
  to_account_id: string | null
  goal_id: string | null
  scope: ExpenseScope
  txn_date: string
  note: string | null
  recurring_id: string | null
  // Udhaar (lend/borrow) fields
  person?: string | null
  parent_tx_id?: string | null
  due_date?: string | null
  is_settled?: boolean
  // Auto-logging
  source?: 'manual' | 'sms' | 'email' | 'telegram'
  merchant?: string | null
  bank_ref?: string | null
  details?: { platform?: string; order_id?: string | null; items?: { name: string; qty: number; price: number | null }[] } | null
  created_at: string
}

// A lend/borrow with its repayments folded in.
export type DebtStatus = {
  tx: Transaction
  direction: 'lent' | 'borrowed'
  person: string
  original: number
  repaid: number
  outstanding: number
  daysOut: number
  overdue: boolean
}

// Raw bank SMS / order email captured by the auto-logging ingest routes.
export type SignalStatus = 'logged' | 'enriched' | 'pending_match' | 'needs_review' | 'ignored' | 'duplicate' | 'backfill'
export type InboundSignal = {
  id: string
  user_id: string
  kind: 'sms' | 'email'
  external_id: string | null
  sender: string | null
  subject: string | null
  body: string
  received_at: string
  parsed: Record<string, unknown> | null
  status: SignalStatus
  transaction_id: string | null
  error: string | null
  created_at: string
}

export type CategorySpend = { categoryId: string; name: string; color: string; total: number }
export type DailySpend = { date: string; income: number; expense: number }

export type CategoryBudgetStatus = {
  categoryId: string
  name: string
  color: string
  budget: number       // monthly_budget (0 if unset)
  spent: number        // this month's expense in this category
  remaining: number    // budget - spent (can be negative)
  pct: number          // 0..100+ (spent/budget*100; 0 if no budget)
  over: boolean        // spent > budget (and budget > 0)
}

export type BudgetOverview = {
  totalBalance: number
  monthIncome: number
  monthExpense: number                // SELF (personal) expense only
  monthExpenseFamily: number          // family expense this month
  monthNet: number                    // income − (self + family)
  accounts: (FinanceAccount & { balance: number })[]
  categorySpend: CategorySpend[]      // SELF expense breakdown for the month
  categorySpendFamily: CategorySpend[]// family expense breakdown for the month
  dailySeries: DailySpend[]           // per-day income/expense for the month
  recentTransactions: Transaction[]   // latest 8
}

export type SavingsGoal = {
  id: string
  user_id: string
  name: string
  target_amount: number
  target_date: string | null
  icon: string | null
  color: string | null
  is_achieved: boolean
  sort_order: number
  created_at: string
}

export type SavingsContribution = {
  id: string
  user_id: string
  goal_id: string
  amount: number
  contributed_at: string
  note: string | null
  created_at: string
}

export type SavingsGoalStatus = SavingsGoal & {
  saved: number
  remaining: number
  pct: number          // 0..100 (capped)
  daysLeft: number | null
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly'

export type RecurringRule = {
  id: string
  user_id: string
  type: 'income' | 'expense'
  amount: number
  category_id: string | null
  account_id: string | null
  note: string | null
  frequency: RecurringFrequency
  next_run: string
  is_active: boolean
  created_at: string
}

export type MonthlyTrend = { month: string; label: string; income: number; expense: number; net: number }

// ─── Fitness & Nutrition ──────────────────────
export type NutritionTargets = {
  user_id: string
  weight_kg: number | null
  height_cm: number | null
  age: number | null
  sex: 'male' | 'female' | null
  activity_level: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active' | null
  goal: 'cut' | 'maintain' | 'bulk'
  tdee_kcal: number | null
  target_kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  targets_manual: boolean
  updated_at: string
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink'
export type MealSource = 'manual' | 'photo' | 'suggestion' | 'capture' | 'plan'

export type Meal = {
  id: string
  user_id: string
  meal_date: string
  eaten_at: string
  meal_type: MealType
  name: string
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  photo_path: string | null
  source: MealSource
  created_at: string
  meal_items?: MealItem[]
}

export type MealItem = {
  id: string
  meal_id: string
  user_id: string
  name: string
  portion: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  sort_order: number
}

// Client-side editable item (pre-save, e.g. in the confirmation editor).
export type MealDraftItem = {
  name: string
  portion: string
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  confidence?: 'high' | 'medium' | 'low'
}

export type MacroDay = { date: string; kcal: number; protein: number; carbs: number; fat: number }

export type PantryItem = {
  id: string
  user_id: string
  name: string
  category: string | null
  created_at: string
}

export type Workout = {
  id: string
  user_id: string
  title: string
  started_at: string
  ended_at: string | null
  source: 'hevy_csv' | 'hevy_api' | 'manual' | 'live'
  external_id: string | null
  created_at: string
  program_day_id: string | null
  notes: string | null
  perceived_effort: number | null
  duration_seconds: number | null
  workout_sets?: WorkoutSet[]
}

export type WorkoutSet = {
  id: string
  workout_id: string
  user_id: string
  exercise_title: string
  exercise_id: string | null
  set_index: number
  set_type: string | null
  weight_kg: number | null
  reps: number | null
  distance_km: number | null
  duration_seconds: number | null
  hold_seconds: number | null
  is_warmup: boolean
  is_pr: boolean
  completed_at: string | null
  rpe: number | null
}

// ─── Exercise library ───────────────────────────────────────────
// `metric_type` is the keystone: it decides which inputs the logger renders,
// which stats are computable, and how a PR is defined for this movement.
export type MetricType =
  | 'weight_reps'           // squat, bench          → weight + reps
  | 'reps'                  // push-up               → reps
  | 'weighted_bodyweight'   // weighted pull-up      → added weight + reps
  | 'assisted_bodyweight'   // assisted dip          → assistance + reps
  | 'duration'              // plank                 → seconds
  | 'weight_duration'       // isometric calf raise  → weight + hold seconds
  | 'distance_duration'     // treadmill             → distance + time

export type Equipment =
  | 'barbell' | 'dumbbell' | 'machine' | 'cable'
  | 'bodyweight' | 'smith' | 'kettlebell' | 'band' | 'other'

export type Exercise = {
  id: string
  user_id: string | null
  name: string
  slug: string
  metric_type: MetricType
  primary_muscle: string
  secondary_muscles: string[]
  equipment: Equipment
  form_cues: string[]
  demo_url: string | null
  is_isometric: boolean
  default_rest_seconds: number
  is_archived: boolean
  created_at: string
}

// ─── Programme ──────────────────────────────────────────────────
export type DayType = 'lift' | 'run' | 'rest'
export type RunType = 'easy' | 'long' | 'tempo' | 'interval' | 'recovery' | 'strides'

export type Program = {
  id: string
  user_id: string
  name: string
  description: string | null
  block_number: number
  weeks: number
  start_date: string | null
  is_active: boolean
  created_at: string
  program_days?: ProgramDay[]
}

export type ProgramDay = {
  id: string
  program_id: string
  user_id: string
  day_of_week: number          // 0 = Monday
  day_type: DayType
  title: string
  scheduled_time: string | null
  target_distance_km: number | null
  run_type: RunType | null
  notes: string | null
  program_exercises?: ProgramExercise[]
}

export type ProgramExercise = {
  id: string
  program_day_id: string
  user_id: string
  exercise_id: string
  order_index: number
  target_sets: number
  target_reps_min: number | null
  target_reps_max: number | null
  target_hold_seconds: number | null
  rest_seconds: number
  notes: string | null
  exercises?: Exercise
}

// ─── Runs ───────────────────────────────────────────────────────
export type Run = {
  id: string
  user_id: string
  source: 'strava' | 'manual' | 'gpx'
  external_id: string | null
  started_at: string
  name: string | null
  distance_m: number
  moving_time_s: number
  elapsed_time_s: number | null
  avg_hr: number | null
  max_hr: number | null
  elevation_gain_m: number | null
  run_type: RunType | null
  splits: unknown
  program_day_id: string | null
  created_at: string
}

// ─── Meal plan ──────────────────────────────────────────────────
export type MealPlanItem = {
  id: string
  user_id: string
  day_of_week: number          // 0 = Monday
  slot_time: string
  slot_label: string
  meal_type: MealType
  title: string
  detail: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  order_index: number
  is_training: boolean
  created_at: string
}

// ─── Live session (client-side draft shape) ─────────────────────
export type DraftSet = {
  key: string
  weight_kg: number | null
  reps: number | null
  hold_seconds: number | null
  duration_seconds: number | null
  distance_km: number | null
  rpe: number | null
  is_warmup: boolean
  done: boolean
}

export type DraftExercise = {
  key: string
  exercise_id: string
  name: string
  metric_type: MetricType
  primary_muscle: string
  form_cues: string[]
  is_isometric: boolean
  rest_seconds: number
  target_sets: number
  target_reps_min: number | null
  target_reps_max: number | null
  target_hold_seconds: number | null
  sets: DraftSet[]
}

export type SessionDraft = {
  title: string
  startedAt: string
  programDayId: string | null
  exercises: DraftExercise[]
}

// ─── Stats ──────────────────────────────────────────────────────
export type StreakDay = {
  date: string
  lifted: boolean
  ran: boolean
  volumeKg: number
  distanceKm: number
}

export type MuscleVolume = { muscle: string; sets: number; volumeKg: number }
export type E1rmPoint = { date: string; e1rm: number }
export type RunTrendPoint = { date: string; distanceKm: number; paceSecPerKm: number; avgHr: number | null }

// ─── Schedule primitives ────────────────────────────────────────
export type ClassScheduleItem = {
  id: string
  user_id: string
  day_of_week: number          // 0 = Monday
  start_time: string           // 'HH:MM:SS'
  end_time: string
  course_code: string | null
  title: string
  location: string | null
  term: string | null
  is_active: boolean
  // Set when it comes from Google Calendar: the dates it runs between and the ones it skips.
  from_date?: string | null
  until_date?: string | null
  skip_dates?: string[] | null
  counts?: boolean             // false for teaching hours: in the day, without attendance
  source?: 'google' | null
}

export type RoutineSettings = {
  user_id: string
  wake_time: string
  routine_minutes: number
  commute_minutes: number
  sleep_time: string
  winddown_minutes: number
  gym_closed_from: string | null
  gym_closed_to: string | null
}

export type DayOverride = {
  id: string
  user_id: string
  date: string
  kind: 'holiday' | 'exam' | 'travel' | 'skip_training' | 'custom'
  note: string | null
}

// ─── Meal options ───────────────────────────────────────────────
export type MealCategory =
  | 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'pre_workout' | 'post_workout'

export type MealOption = {
  id: string
  user_id: string
  category: MealCategory
  title: string
  detail: string | null
  recipe: string | null
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  fibre_g: number
  tags: string[]
  prep_minutes: number | null
  is_archived: boolean
}

// ─── Day plan ───────────────────────────────────────────────────
export type BlockKind =
  | 'sleep' | 'wake' | 'routine' | 'travel' | 'class'
  | 'run' | 'lift' | 'mobility' | 'meal' | 'study' | 'winddown'

export type TimelineBlock = {
  start: string                // 'HH:MM'
  end: string
  kind: BlockKind
  title: string
  detail?: string
  meta?: string
  macros?: { kcal: number; protein_g: number }
  mealPlanItemId?: string
  conflict?: string            // surfaced, never silently resolved
}

export type DayPlan = {
  date: string                 // 'YYYY-MM-DD'
  dayOfWeek: number
  blocks: TimelineBlock[]
  warnings: string[]
  totals: { kcal: number; protein_g: number }
}

// ─── HR zones & streams ─────────────────────────────────────────
export type HrZones = {
  user_id: string
  max_hr: number
  resting_hr: number
  z1_max: number
  z2_max: number
  z3_max: number
  z4_max: number
  z5_max: number
  source: 'manual' | 'strava' | 'estimated' | 'observed'
}

export type RunStream = {
  run_id: string
  user_id: string
  time_s: number[]
  heartrate: number[]
  velocity_ms: number[]
  cadence: number[]
  altitude: number[]
  distance_m: number[]
}

export type RunLap = {
  id: string
  run_id: string
  lap_index: number
  distance_m: number | null
  moving_time_s: number | null
  avg_hr: number | null
  max_hr: number | null
  avg_speed_ms: number | null
}

// ─── Load model ─────────────────────────────────────────────────
export type ZoneSeconds = { z1: number; z2: number; z3: number; z4: number; z5: number }

export type LoadPoint = { date: string; runLoad: number; liftLoad: number; total: number }

export type AcwrPoint = {
  date: string
  acute: number
  chronic: number
  ratio: number
  band: 'detraining' | 'optimal' | 'caution' | 'high_risk' | 'insufficient'
}

export type Decoupling = {
  runId: string
  date: string
  percent: number
  valid: boolean
  reason?: string             // why it was suppressed
}

// ─── Readiness & prescriptions ──────────────────────────────────
export type DailyReadiness = {
  user_id: string
  date: string
  readiness: number
  sleep_hours: number | null
  resting_hr: number | null
  soreness: number | null
  note: string | null
}

export type PrescribedSession = {
  kind: 'run' | 'lift' | 'rest'
  title: string
  distanceKm?: number
  paceRange?: string
  hrRange?: string
  exercises?: { name: string; sets: number; reps: string }[]
  adjustment?: 'hold' | 'reduce' | 'progress'
}

export type Prescription = {
  id: string
  user_id: string
  date: string
  program_day_id: string | null
  status: 'proposed' | 'accepted' | 'modified' | 'skipped'
  session: PrescribedSession
  reasoning: string
  inputs_used: string[]
  flags: string[]
  created_at: string
}

export type MonthlyReport = {
  month: string
  lifts: number
  runs: number
  totalVolumeKg: number
  totalDistanceKm: number
  totalSets: number
  prCount: number
  adherencePct: number
  avgRunPaceSecPerKm: number | null
  bestLifts: { exercise: string; e1rm: number }[]
}
