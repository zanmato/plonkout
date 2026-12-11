package exercise_test

import (
	"net/http"
	"net/url"
	"testing"
	"time"

	"github.com/zanmato/plonkout/server/internal/exercise"
	"github.com/zanmato/plonkout/server/internal/platform/apitest"
	"github.com/zanmato/plonkout/server/internal/workout"
)

func ptr[T any](v T) *T { return &v }

type lift struct {
	arm, kind string
	weight    float64
	reps      int32
}

// logLifts stores a workout with one exercise and answers with its id.
func logLifts(t *testing.T, h *apitest.Harness, u apitest.User, started time.Time, name string, lifts ...lift) string {
	t.Helper()
	sets := make([]workout.WorkoutSet, len(lifts))
	for i, l := range lifts {
		kind := l.kind
		if kind == "" {
			kind = "regular"
		}
		sets[i] = workout.WorkoutSet{Type: kind, Weight: ptr(l.weight), Reps: ptr(l.reps), Arm: l.arm}
	}
	var created workout.Workout
	h.Expect(h.Do(http.MethodPost, "/workouts", workout.WorkoutInput{
		Name: "Pass", Started: started,
		Exercises: []workout.WorkoutExercise{{
			Name: name, MuscleGroup: "Chest", Type: "strength", DisplayType: "reps", Intensity: ptr("heavy"), Sets: sets,
		}},
	}, u.Session), http.StatusCreated).Decode(t, &created)
	return created.ID.String()
}

func date(y, m, d int) time.Time { return time.Date(y, time.Month(m), d, 17, 0, 0, 0, time.UTC) }

func seedRecords(t *testing.T, h *apitest.Harness, u apitest.User) (last string) {
	t.Helper()
	logLifts(t, h, u, date(2025, 1, 10), "Bench Press", lift{weight: 100, reps: 5}, lift{weight: 110, reps: 1})
	logLifts(t, h, u, date(2025, 2, 10), "Pronation Curl", lift{arm: "right", weight: 25, reps: 5}, lift{arm: "left", weight: 21, reps: 5})
	logLifts(t, h, u, date(2026, 3, 10), "Bench Press",
		lift{kind: "warmup", weight: 200, reps: 1}, lift{weight: 105, reps: 5})
	logLifts(t, h, u, date(2026, 4, 10), "Pronation Curl", lift{arm: "right", weight: 27.5, reps: 5})
	logLifts(t, h, u, date(2026, 6, 10), "Bench Press", lift{weight: 102.5, reps: 3})
	return logLifts(t, h, u, date(2026, 7, 10), "Bench Press", lift{weight: 112.5, reps: 2})
}

type row struct {
	reps   int32
	arm    string
	weight float64
	year   int
}

func rows(e exercise.ExerciseRecords) []row {
	out := make([]row, len(e.Records))
	for i, r := range e.Records {
		out[i] = row{r.Reps, r.Arm, r.Weight, r.Date.Year()}
	}
	return out
}

func equalRows(a, b []row) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func TestRecords(t *testing.T) {
	h := apitest.New(t)
	u, other := h.NewUser(), h.NewUser()
	seedRecords(t, h, u)

	var all exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records", nil, u.Session), http.StatusOK).Decode(t, &all)
	if len(all.Years) != 2 || all.Years[0] != 2026 || all.Years[1] != 2025 {
		t.Fatalf("unexpected years %v", all.Years)
	}
	if len(all.Exercises) != 2 || all.Exercises[0].Name != "Bench Press" || all.Exercises[1].Name != "Pronation Curl" {
		t.Fatalf("unexpected exercises %+v", all.Exercises)
	}
	// 112.5 × 2 beat the 110 single, so the 1 rep row is gone. 102.5 × 3 beat
	// nothing, and the 200 kg warm up does not count.
	bench := all.Exercises[0]
	if want := []row{{2, "", 112.5, 2026}, {5, "", 105, 2026}}; bench.SingleArm || !equalRows(rows(bench), want) {
		t.Fatalf("bench records %+v, want %+v", rows(bench), want)
	}
	curl := all.Exercises[1]
	if want := []row{{5, "left", 21, 2025}, {5, "right", 27.5, 2026}}; !curl.SingleArm || !equalRows(rows(curl), want) {
		t.Fatalf("curl records %+v, want %+v", rows(curl), want)
	}

	// A year keeps the rep counts with a record set in it, with the other
	// arm's record for the same reps.
	var y2025 exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records?year=2025", nil, u.Session), http.StatusOK).Decode(t, &y2025)
	if len(y2025.Exercises) != 1 || !equalRows(rows(y2025.Exercises[0]), rows(curl)) {
		t.Fatalf("unexpected 2025 records %+v", y2025.Exercises)
	}
	var y2024 exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records?year=2024", nil, u.Session), http.StatusOK).Decode(t, &y2024)
	if len(y2024.Exercises) != 0 || len(y2024.Years) != 2 {
		t.Fatalf("unexpected 2024 records %+v", y2024)
	}

	var theirs exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records", nil, other.Session), http.StatusOK).Decode(t, &theirs)
	if len(theirs.Exercises) != 0 || len(theirs.Years) != 0 {
		t.Fatal("another user's records were listed")
	}
}

func TestExerciseHistory(t *testing.T) {
	h := apitest.New(t)
	u, other := h.NewUser(), h.NewUser()
	last := seedRecords(t, h, u)

	q := url.Values{"name": {"Bench Press", "pronation curl", "Nothing"}, "excludeWorkoutId": {last}}
	var history []exercise.History
	h.Expect(h.Do(http.MethodGet, "/exercises/history?"+q.Encode(), nil, u.Session), http.StatusOK).Decode(t, &history)
	if len(history) != 3 || history[0].Name != "Bench Press" || history[1].Name != "pronation curl" {
		t.Fatalf("unexpected history %+v", history)
	}
	bench := history[0].Entries
	if len(bench) != 3 || !bench[0].Started.Equal(date(2026, 6, 10)) || !bench[2].Started.Equal(date(2025, 1, 10)) {
		t.Fatalf("expected the three bench workouts but the excluded one, newest first: %+v", bench)
	}
	if len(bench[1].Sets) != 2 || bench[1].Sets[0].Type != "warmup" || *bench[1].Intensity != "heavy" {
		t.Fatalf("an entry carries every set as logged: %+v", bench[1])
	}
	if len(history[1].Entries) != 2 || len(history[2].Entries) != 0 {
		t.Fatalf("unexpected curl or unknown history %+v", history[1:])
	}

	var theirs []exercise.History
	h.Expect(h.Do(http.MethodGet, "/exercises/history?name=Bench+Press", nil, other.Session), http.StatusOK).Decode(t, &theirs)
	if len(theirs) != 1 || len(theirs[0].Entries) != 0 {
		t.Fatal("another user's history was listed")
	}

	h.Expect(h.Do(http.MethodGet, "/exercises/history", nil, u.Session), http.StatusUnprocessableEntity)
}

func TestRecordsCountWorkingSetsOnly(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	logLifts(t, h, u, date(2026, 1, 5), "Bench Press",
		lift{weight: 100, reps: 5}, lift{kind: "failure", weight: 100, reps: 6}, lift{kind: "drop", weight: 120, reps: 8})

	var all exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records", nil, u.Session), http.StatusOK).Decode(t, &all)
	// The set to failure counts, the drop set does not
	if len(all.Exercises) != 1 || !equalRows(rows(all.Exercises[0]), []row{{6, "", 100, 2026}}) {
		t.Fatalf("unexpected records %+v", all.Exercises)
	}
}

func TestRecordsCountBothArmsForEach(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	logLifts(t, h, u, date(2026, 1, 5), "Side Pressure", lift{arm: "both", weight: 30, reps: 5})
	logLifts(t, h, u, date(2026, 1, 12), "Side Pressure", lift{arm: "right", weight: 28, reps: 5})

	var all exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records", nil, u.Session), http.StatusOK).Decode(t, &all)
	side := all.Exercises[0]
	if want := []row{{5, "left", 30, 2026}, {5, "right", 30, 2026}}; !side.SingleArm || !equalRows(rows(side), want) {
		t.Fatalf("side pressure records %+v, want %+v", rows(side), want)
	}
}

func TestRecordYearsInTheUsersTimeZone(t *testing.T) {
	h := apitest.New(t)
	u := h.NewUser()
	// New Year's Eve in UTC, already 2026 in Stockholm
	logLifts(t, h, u, time.Date(2025, 12, 31, 23, 30, 0, 0, time.UTC), "Bench Press", lift{weight: 100, reps: 5})

	var utc, stockholm exercise.Records
	h.Expect(h.Do(http.MethodGet, "/exercises/records?year=2025", nil, u.Session), http.StatusOK).Decode(t, &utc)
	h.Expect(h.Do(http.MethodGet, "/exercises/records?year=2026&tz=Europe/Stockholm", nil, u.Session), http.StatusOK).
		Decode(t, &stockholm)
	if len(utc.Exercises) != 1 || utc.Years[0] != 2025 {
		t.Fatalf("unexpected UTC records %+v", utc)
	}
	if len(stockholm.Exercises) != 1 || stockholm.Years[0] != 2026 {
		t.Fatalf("unexpected Stockholm records %+v", stockholm)
	}
	for _, tz := range []string{"Mars/Olympus", "Local"} {
		r := h.Expect(h.Do(http.MethodGet, "/exercises/records?tz="+tz, nil, u.Session), http.StatusUnprocessableEntity)
		if r.Code(t) != "invalid_time_zone" {
			t.Fatalf("unexpected problem %s", r.Body)
		}
	}
}
