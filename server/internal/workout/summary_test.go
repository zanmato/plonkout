package workout_test

import (
	"compress/gzip"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"

	"github.com/zanmato/plonkout/server/internal/platform/api"
	"github.com/zanmato/plonkout/server/internal/platform/apitest"
	"github.com/zanmato/plonkout/server/internal/workout"
)

func set(weight float64, reps int32) workout.WorkoutSet {
	return workout.WorkoutSet{Type: "regular", Weight: ptr(weight), Reps: ptr(reps)}
}

func armSet(arm string, weight float64, reps int32) workout.WorkoutSet {
	s := set(weight, reps)
	s.Arm = arm
	return s
}

func bench(sets ...workout.WorkoutSet) workout.WorkoutExercise {
	return workout.WorkoutExercise{
		Name: "Bench Press", MuscleGroup: "Chest", Type: "strength", DisplayType: "reps",
		Intensity: ptr("heavy"), Sets: sets,
	}
}

func pronation(sets ...workout.WorkoutSet) workout.WorkoutExercise {
	return workout.WorkoutExercise{
		Name: "Pronation Curl", MuscleGroup: "Forearm", Type: "strength", DisplayType: "reps",
		SingleArm: true, Sets: sets,
	}
}

func TestWorkoutSummaries(t *testing.T) {
	h := apitest.New(t)
	u, other := h.NewUser(), h.NewUser()

	day := func(d int) time.Time { return time.Date(2026, 9, d, 17, 0, 0, 0, time.UTC) }
	post := func(in workout.WorkoutInput) {
		h.Expect(h.Do(http.MethodPost, "/workouts", in, u.Session), http.StatusCreated)
	}
	post(workout.WorkoutInput{
		Name: "A", Started: day(1), Ended: ptr(day(1).Add(40 * time.Minute)),
		Exercises: []workout.WorkoutExercise{
			bench(workout.WorkoutSet{Type: "warmup", Weight: ptr(60.0), Reps: ptr(int32(10))}, set(100, 5), set(90, 8)),
			pronation(armSet("right", 25, 5), armSet("left", 21, 5)),
			{
				Name: "Plank", MuscleGroup: "Abs", Type: "strength", DisplayType: "time",
				Sets: []workout.WorkoutSet{{Type: "regular", Time: "0:45"}, {Type: "regular", Time: "1:10"}},
			},
		},
	})
	post(workout.WorkoutInput{
		Name: "B", Started: day(8),
		Exercises: []workout.WorkoutExercise{
			bench(set(100, 5), set(95, 8)),
			pronation(armSet("right", 27.5, 3), armSet("left", 20, 5)),
		},
	})
	post(workout.WorkoutInput{
		Name: "C", Started: day(15), Ended: ptr(day(15).Add(time.Hour)),
		Exercises: []workout.WorkoutExercise{
			bench(set(102.5, 3), workout.WorkoutSet{Type: "regular"}),
		},
	})

	var first workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries?limit=2", nil, u.Session), http.StatusOK).Decode(t, &first)
	if len(first.Workouts) != 2 || first.Workouts[0].Name != "C" || first.Workouts[1].Name != "B" || first.Next == "" {
		t.Fatalf("unexpected first page %+v", first)
	}
	c := first.Workouts[0]
	if c.DurationSeconds == nil || *c.DurationSeconds != 3600 {
		t.Fatalf("unexpected duration %v", c.DurationSeconds)
	}
	if got := c.Exercises[0]; got.Sets != 1 || len(got.TopSets) != 1 || *got.TopSets[0].Weight != 102.5 || !got.TopSets[0].Record {
		t.Fatalf("102.5 × 3 beats 100 × 5 and should be a record, an empty set should not count: %+v", got)
	}

	b := first.Workouts[1]
	if b.DurationSeconds != nil {
		t.Fatal("a workout that has not ended has no duration")
	}
	if top := b.Exercises[0].TopSets[0]; *top.Weight != 100 || *top.Reps != 5 || top.Record {
		t.Fatalf("matching 100 × 5 is not a record: %+v", top)
	}
	arms := b.Exercises[1].TopSets
	if len(arms) != 2 || arms[0].Arm != "left" || arms[1].Arm != "right" {
		t.Fatalf("expected a top set per arm, left first: %+v", arms)
	}
	if arms[0].Record || !arms[1].Record {
		t.Fatalf("27.5 × 3 on the right is a record, 20 × 5 on the left is not: %+v", arms)
	}

	var second workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries?limit=2&cursor="+url.QueryEscape(first.Next), nil, u.Session),
		http.StatusOK).Decode(t, &second)
	if len(second.Workouts) != 1 || second.Workouts[0].Name != "A" || second.Next != "" {
		t.Fatalf("unexpected last page %+v", second)
	}
	a := second.Workouts[0]
	if *a.DurationSeconds != 2400 {
		t.Fatalf("unexpected duration %d", *a.DurationSeconds)
	}
	if got := a.Exercises[0]; got.Sets != 2 || got.Volume != 1220 || *got.TopSets[0].Weight != 100 || got.TopSets[0].Record || *got.Intensity != "heavy" {
		t.Fatalf("warm ups do not count, and a first time is not a record: %+v", got)
	}
	if plank := a.Exercises[2]; plank.TopSets[0].Time != "1:10" || plank.TopSets[0].Record || plank.TotalSeconds != 115 {
		t.Fatalf("the longest hold is the top set of a time exercise, holds set no records, and add up: %+v", plank)
	}

	var plain workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries?records=false&limit=1", nil, u.Session), http.StatusOK).Decode(t, &plain)
	if top := plain.Workouts[0].Exercises[0].TopSets[0]; *top.Weight != 102.5 || top.Record {
		t.Fatalf("records=false still flagged a record: %+v", top)
	}

	var ranged workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries?from="+day(5).Format(time.RFC3339)+"&to="+day(10).Format(time.RFC3339),
		nil, u.Session), http.StatusOK).Decode(t, &ranged)
	if len(ranged.Workouts) != 1 || ranged.Workouts[0].Name != "B" {
		t.Fatalf("unexpected range %+v", ranged)
	}

	var theirs workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries", nil, other.Session), http.StatusOK).Decode(t, &theirs)
	if len(theirs.Workouts) != 0 {
		t.Fatal("another user's workouts were listed")
	}

	r := h.Expect(h.Do(http.MethodGet, "/workouts/summaries?cursor=bm9wZQ", nil, u.Session), http.StatusUnprocessableEntity)
	if r.Code(t) != "invalid_cursor" {
		t.Fatalf("unexpected problem %s", r.Body)
	}
}

func TestSeconds(t *testing.T) {
	for text, want := range map[string]int{
		"0:45": 45, "1:10": 70, "1:02:30": 3750, "90": 90, "45s": 45, "30m": 1800, "1h 30m": 5400,
		"2 min": 120, "": 0, "soon": 0,
	} {
		if got := workout.Seconds(text); got != want {
			t.Errorf("Seconds(%q) = %d, want %d", text, got, want)
		}
	}
}

func TestAPIAnswersAreGzipped(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	for i := range 5 {
		h.Expect(h.Do(http.MethodPost, "/workouts", benchDay(time.Date(2026, 9, 1+i, 17, 0, 0, 0, time.UTC)), u.Session),
			http.StatusCreated)
	}
	req := httptest.NewRequest(http.MethodGet, "/api/workouts", nil)
	req.Header.Set("Accept-Encoding", "gzip")
	req.AddCookie(&http.Cookie{Name: api.SessionCookie, Value: u.Session})
	rec := httptest.NewRecorder()
	h.Handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || rec.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected a gzipped 200, got %d %q", rec.Code, rec.Header().Get("Content-Encoding"))
	}
	gz, err := gzip.NewReader(rec.Body)
	if err != nil {
		t.Fatal(err)
	}
	var workouts []workout.Workout
	if err := json.NewDecoder(gz).Decode(&workouts); err != nil || len(workouts) != 5 {
		t.Fatalf("decode the gzipped list: %v, %d workouts", err, len(workouts))
	}
}

func TestTopSetRecordsCountBothArms(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	day := func(d int) time.Time { return time.Date(2026, 9, d, 17, 0, 0, 0, time.UTC) }
	for i, sets := range [][]workout.WorkoutSet{
		{armSet("both", 30, 5)},
		{armSet("right", 28, 5)},
		{armSet("right", 31, 5), armSet("left", 26, 5)},
	} {
		h.Expect(h.Do(http.MethodPost, "/workouts", workout.WorkoutInput{
			Name: "Side", Started: day(1 + 7*i), Exercises: []workout.WorkoutExercise{pronation(sets...)},
		}, u.Session), http.StatusCreated)
	}

	var page workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries", nil, u.Session), http.StatusOK).Decode(t, &page)
	third, second, first := page.Workouts[0].Exercises[0], page.Workouts[1].Exercises[0], page.Workouts[2].Exercises[0]
	if first.TopSets[0].Record {
		t.Fatal("the first time is not a record")
	}
	if second.TopSets[0].Arm != "right" || second.TopSets[0].Record {
		t.Fatalf("28 × 5 on the right does not beat 30 × 5 with both arms: %+v", second.TopSets)
	}
	// left 26 × 5 is under the 30 × 5 both arms did, right 31 × 5 beats it
	if third.TopSets[0].Arm != "left" || third.TopSets[0].Record || !third.TopSets[1].Record {
		t.Fatalf("unexpected record flags %+v", third.TopSets)
	}
}

func TestCardioTotals(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	h.Expect(h.Do(http.MethodPost, "/workouts", workout.WorkoutInput{
		Name: "Run", Started: time.Date(2026, 9, 1, 7, 0, 0, 0, time.UTC),
		Exercises: []workout.WorkoutExercise{{
			Name: "Running", Type: "cardio", DisplayType: "time",
			Sets: []workout.WorkoutSet{
				{Type: "warmup", Time: "5:00", Distance: ptr(0.8)},
				{Type: "regular", Time: "30:00", Distance: ptr(5.0)},
				{Type: "regular", Time: "15m", Distance: ptr(2.5)},
			},
		}},
	}, u.Session), http.StatusCreated)
	var page workout.WorkoutPage
	h.Expect(h.Do(http.MethodGet, "/workouts/summaries", nil, u.Session), http.StatusOK).Decode(t, &page)
	if run := page.Workouts[0].Exercises[0]; run.TotalSeconds != 2700 || run.TotalDistance != 7.5 || run.Sets != 2 {
		t.Fatalf("expected 45 minutes and 7.5 over the working sets: %+v", run)
	}
}
