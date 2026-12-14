-- The queries the frontend runs now that it reads and writes Supabase instead of
-- localStorage (frontend/src/lib/workoutsApi.ts): the workout list with nested
-- exercises and sets, delete with cascade, the exercise picker and profile edits.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

select has_column('public', 'workouts', 'created_at', 'workouts.created_at exists (the frontend orders same-day workouts by it)');

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.com');
insert into public.exercises (id, name, owner_id)
  values ('33333333-3333-3333-3333-333333333333', 'Bob Sled Push', '22222222-2222-2222-2222-222222222222');

set local role authenticated;

-- ---- Bob logs a workout ---------------------------------------------
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select isnt(
  public.save_workout('{"name":"Bob Day","date":"2026-12-01","duration":30,
    "exercises":[{"name":"Squat","sets":[{"reps":5,"weight":100}]}]}'::jsonb),
  null, 'Bob logs a workout');
select isnt(set_config('test.bob_workout', (select id::text from public.workouts where name = 'Bob Day'), true), null, 'remember Bob''s workout id');

-- ---- act as Alice -------------------------------------------------
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select isnt(
  public.save_workout('{"name":"Push Day","date":"2026-12-02","duration":60,"exercises":[
    {"name":"Lateral Raises","sets":[{"reps":12,"weight":20}]},
    {"name":"Bench Press","sets":[{"reps":8,"weight":135.5},{"reps":6,"weight":145}]}]}'::jsonb),
  null, 'Alice logs a workout');

-- fetchWorkouts(): workouts ordered newest first
select results_eq(
  $$ select name, workout_date, duration_minutes from public.workouts order by workout_date desc, created_at desc $$,
  $$ values ('Push Day'::text, '2026-12-02'::date, 60) $$,
  'the workout list returns only the caller''s workouts');

-- the nested part of the same request: workout_exercises(position, exercises(name), workout_sets(...))
select results_eq(
  $$ select we.position::int, e.name, s.set_number::int, s.reps, s.weight
     from public.workouts w
     join public.workout_exercises we on we.workout_id = w.id
     join public.exercises e          on e.id = we.exercise_id
     join public.workout_sets s       on s.workout_exercise_id = we.id
     where w.name = 'Push Day'
     order by we.position, s.set_number $$,
  $$ values (1, 'Lateral Raises'::text, 1, 12, 20.00::numeric),
            (2, 'Bench Press'::text,    1,  8, 135.50::numeric),
            (2, 'Bench Press'::text,    2,  6, 145.00::numeric) $$,
  'exercises come back with their library names and sets, in logged order');
select is((select count(*)::int from public.workout_sets), 3, 'Alice only sees the sets of her own workouts');

-- fetchExerciseNames(): the exercise picker
select ok((select count(*) from public.exercises where owner_id is null) > 0, 'the exercise picker includes the global library');
select is((select count(*)::int from public.exercises where name = 'Bob Sled Push'), 0, 'the exercise picker hides other users'' custom exercises');

-- deleteWorkout(): Bob's row is invisible to Alice, so her delete matches nothing
delete from public.workouts where id = current_setting('test.bob_workout')::uuid;
delete from public.workouts where name = 'Push Day';
select is((select count(*)::int from public.workouts), 0, 'Alice deletes her own workout');

reset role;
select is((select count(*)::int from public.workout_exercises), 1, 'deleting a workout removes its exercises (only Bob''s remain)');
select is((select count(*)::int from public.workout_sets), 1, 'deleting a workout removes its sets (only Bob''s remain)');
select is((select name from public.workouts), 'Bob Day', 'Alice cannot delete Bob''s workout');

-- updateProfile(): display name, bio and experience level
set local role authenticated;
update public.profiles
  set display_name = 'Alice A', bio = 'Upper/lower split', experience_level = 'advanced'
  where id = '11111111-1111-1111-1111-111111111111';
select results_eq(
  $$ select display_name, bio, experience_level from public.profiles $$,
  $$ values ('Alice A'::text, 'Upper/lower split'::text, 'advanced'::text) $$,
  'a user edits their profile and only sees their own');

update public.profiles set display_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222';
reset role;
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'bob', 'a user cannot edit someone else''s profile');

set local role authenticated;
select throws_ok(
  $$ update public.profiles set experience_level = 'expert' where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'an unknown experience level is rejected');
select throws_ok(
  $$ update public.profiles set bio = repeat('x', 281) where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'a bio over 280 characters is rejected');
select throws_ok(
  $$ update public.profiles set display_name = repeat('x', 61) where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'a display name over 60 characters is rejected');

select * from finish();
rollback;
