package workout

import (
	"context"
	"encoding/base64"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gofrs/uuid/v5"
	"github.com/zanmato/plonkout/server/internal/platform/api"
	"github.com/zanmato/plonkout/server/internal/workout/workoutdb"
)

// WorkoutSummary is a workout as the Log tab lists it: what was trained and
// the best set of each exercise, without the sets themselves.
type WorkoutSummary struct {
	ID      uuid.UUID  `json:"id"`
	Name    string     `json:"name"`
	Started time.Time  `json:"started"`
	Ended   *time.Time `json:"ended"`
	// DurationSeconds is null until the workout has ended.
	DurationSeconds *int64            `json:"durationSeconds" doc:"Seconds from start to end, null until the workout has ended."`
	Exercises       []ExerciseSummary `json:"exercises"`
}

// ExerciseSummary is one exercise of a listed workout.
type ExerciseSummary struct {
	ExerciseID  *uuid.UUID `json:"exerciseId,omitempty"`
	Name        string     `json:"name"`
	MuscleGroup string     `json:"muscleGroup"`
	Type        string     `json:"type" enum:"strength,cardio"`
	DisplayType string     `json:"displayType" enum:"reps,time"`
	SingleArm   bool       `json:"singleArm"`
	Intensity   *string    `json:"intensity" enum:"heavy,light"`
	Sets        int        `json:"sets" doc:"Working sets with something logged. Warm ups and empty sets are left out."`
	Volume      float64    `json:"volume" doc:"Weight times reps over the working sets."`
	// TotalSeconds and TotalDistance add up the working sets, for cardio
	// and holds.
	TotalSeconds  int64    `json:"totalSeconds" doc:"The logged times of the working sets added up, in seconds."`
	TotalDistance float64  `json:"totalDistance" doc:"The distances of the working sets added up."`
	TopSets       []TopSet `json:"topSets" doc:"The best working set, one per arm on single arm exercises, left before right."`
}

// TopSet is the best working set of an exercise in a workout. For reps it is
// the heaviest (then the most reps), for time sets the longest hold (then the
// heaviest), for cardio the longest distance (then the longest time).
type TopSet struct {
	Arm      string   `json:"arm" enum:",left,right" doc:"left or right on single arm exercises, empty otherwise."`
	Weight   *float64 `json:"weight"`
	Reps     *int32   `json:"reps"`
	Time     string   `json:"time"`
	Distance *float64 `json:"distance"`
	// Record is set when the set beat the best weight ever done for as many
	// reps or more on this exercise and arm, before the workout. The first
	// time an exercise is done on an arm is not a record.
	Record bool `json:"record" doc:"Heavier than every earlier working set of the exercise and arm with as many reps or more. Never set on the first time, nor when records were not asked for."`
}

// WorkoutPage is one page of the light workout list.
type WorkoutPage struct {
	Workouts []WorkoutSummary `json:"workouts"`
	Next     string           `json:"next,omitempty" doc:"Pass as cursor for the next page. Missing on the last page."`
}

// PageFilter narrows the light workout list.
type PageFilter struct {
	From, To *time.Time
	Cursor   string
	Limit    int32
	// SkipRecords leaves every record flag false, for callers that do not
	// show them, since checking them is the costly part.
	SkipRecords bool
}

// Summaries returns a page of workouts, newest first, with a summary of
// every exercise and whether its top set was a record.
func (s *Service) Summaries(ctx context.Context, f PageFilter) (WorkoutPage, error) {
	params := workoutdb.ListWorkoutPageParams{FromTime: f.From, ToTime: f.To, MaxRows: f.Limit + 1}
	if f.Cursor != "" {
		started, id, err := decodeCursor(f.Cursor)
		if err != nil {
			return WorkoutPage{}, api.Errorf(http.StatusUnprocessableEntity, "invalid_cursor", "the cursor is not one this list handed out")
		}
		params.BeforeStarted, params.BeforeID = &started, &id
	}
	rows, err := s.q.ListWorkoutPage(ctx, params)
	if err != nil {
		return WorkoutPage{}, err
	}
	page := WorkoutPage{Workouts: make([]WorkoutSummary, 0, len(rows))}
	if int32(len(rows)) > f.Limit {
		rows = rows[:f.Limit]
		last := rows[len(rows)-1]
		page.Next = encodeCursor(last.Started, last.ID)
	}
	if len(rows) == 0 {
		return page, nil
	}

	ids := make([]uuid.UUID, len(rows))
	for i, row := range rows {
		ids[i] = row.ID
	}
	exerciseRows, err := s.q.ListWorkoutExercises(ctx, ids)
	if err != nil {
		return WorkoutPage{}, err
	}
	exerciseIDs := make([]uuid.UUID, len(exerciseRows))
	for i, row := range exerciseRows {
		exerciseIDs[i] = row.ID
	}
	setRows, err := s.q.ListWorkoutSets(ctx, exerciseIDs)
	if err != nil {
		return WorkoutPage{}, err
	}
	sets := make(map[uuid.UUID][]workoutdb.WorkoutSet, len(exerciseRows))
	for _, row := range setRows {
		sets[row.WorkoutExerciseID] = append(sets[row.WorkoutExerciseID], row)
	}

	started := make(map[uuid.UUID]time.Time, len(rows))
	for _, row := range rows {
		started[row.ID] = row.Started
	}

	// Top sets that can be records, checked in one query.
	type ref struct {
		workout  uuid.UUID
		exercise int
		top      int
	}
	var (
		candidates []ref
		check      workoutdb.RecordSetsParams
	)
	exercises := make(map[uuid.UUID][]ExerciseSummary, len(rows))
	for _, row := range exerciseRows {
		summary := summarize(row, sets[row.ID])
		list := exercises[row.WorkoutID]
		for i, top := range summary.TopSets {
			if f.SkipRecords || top.Weight == nil || top.Reps == nil || *top.Weight <= 0 || *top.Reps <= 0 {
				continue
			}
			// A set of both arms or no arm is a record when it is one for
			// any arm it counts for.
			for _, arm := range RecordArms(top.Arm) {
				candidates = append(candidates, ref{workout: row.WorkoutID, exercise: len(list), top: i})
				check.Names = append(check.Names, strings.ToLower(row.Name))
				check.Arms = append(check.Arms, arm)
				check.Weights = append(check.Weights, *top.Weight)
				check.Reps = append(check.Reps, *top.Reps)
				check.Started = append(check.Started, started[row.WorkoutID])
			}
		}
		exercises[row.WorkoutID] = append(list, summary)
	}
	if len(candidates) > 0 {
		records, err := s.q.RecordSets(ctx, check)
		if err != nil {
			return WorkoutPage{}, err
		}
		for _, idx := range records {
			c := candidates[idx-1]
			exercises[c.workout][c.exercise].TopSets[c.top].Record = true
		}
	}

	for _, row := range rows {
		summary := WorkoutSummary{
			ID: row.ID, Name: row.Name, Started: row.Started, Ended: row.Ended,
			Exercises: exercises[row.ID],
		}
		if summary.Exercises == nil {
			summary.Exercises = []ExerciseSummary{}
		}
		if row.Ended != nil {
			seconds := int64(row.Ended.Sub(row.Started).Seconds())
			summary.DurationSeconds = &seconds
		}
		page.Workouts = append(page.Workouts, summary)
	}
	return page, nil
}

// summarize counts the working sets of an exercise and picks its top set per arm.
func summarize(row workoutdb.WorkoutExercise, sets []workoutdb.WorkoutSet) ExerciseSummary {
	out := ExerciseSummary{
		ExerciseID: row.ExerciseID, Name: row.Name, MuscleGroup: row.MuscleGroup, Type: row.Type, DisplayType: row.DisplayType,
		SingleArm: row.SingleArm, Intensity: row.Intensity, TopSets: []TopSet{},
	}
	best := map[string]workoutdb.WorkoutSet{}
	for _, set := range sets {
		if set.Type == "warmup" || !logged(set) {
			continue
		}
		out.Sets++
		out.Volume += value(set.Weight) * float64(int32Value(set.Reps))
		out.TotalSeconds += int64(Seconds(set.Time))
		out.TotalDistance += value(set.Distance)
		arm := ArmKey(set.Arm)
		if current, ok := best[arm]; !ok || better(row, set, current) {
			best[arm] = set
		}
	}
	for _, arm := range []string{"", "left", "right"} {
		set, ok := best[arm]
		if !ok {
			continue
		}
		out.TopSets = append(out.TopSets, TopSet{
			Arm: arm, Weight: set.Weight, Reps: set.Reps, Time: set.Time, Distance: set.Distance,
		})
	}
	return out
}

// ArmKey groups sets for their top set: left or right, or empty for sets of
// both arms or of no arm in particular.
func ArmKey(arm string) string {
	if arm == "left" || arm == "right" {
		return arm
	}
	return ""
}

// RecordArms are the arms a set counts for in records. Like the editor's arm
// compatibility, a set of both arms or of no arm counts for either arm, and
// for the exercise as a whole.
func RecordArms(arm string) []string {
	if arm == "left" || arm == "right" {
		return []string{arm}
	}
	return []string{"", "left", "right"}
}

func logged(set workoutdb.WorkoutSet) bool {
	return value(set.Weight) > 0 || int32Value(set.Reps) > 0 || value(set.Distance) > 0 ||
		strings.ContainsAny(set.Time, "123456789")
}

// better says whether a beats b as the top set of the exercise.
func better(e workoutdb.WorkoutExercise, a, b workoutdb.WorkoutSet) bool {
	type key [2]float64
	rank := func(s workoutdb.WorkoutSet) key {
		switch {
		case e.Type == "cardio":
			return key{value(s.Distance), float64(Seconds(s.Time))}
		case e.DisplayType == "time":
			return key{float64(Seconds(s.Time)), value(s.Weight)}
		default:
			return key{value(s.Weight), float64(int32Value(s.Reps))}
		}
	}
	ra, rb := rank(a), rank(b)
	return ra[0] > rb[0] || (ra[0] == rb[0] && ra[1] > rb[1])
}

// Seconds reads a logged time such as "0:45", "1:02:30", "90", "45s",
// "30m" or "1h 30m". A bare number is seconds. Anything else is 0.
func Seconds(text string) int {
	text = strings.TrimSpace(strings.ToLower(text))
	if text == "" {
		return 0
	}
	if strings.Contains(text, ":") {
		total := 0
		for _, part := range strings.Split(text, ":") {
			n, err := strconv.ParseFloat(strings.TrimSpace(part), 64)
			if err != nil {
				return 0
			}
			total = total*60 + int(n)
		}
		return total
	}
	if n, err := strconv.ParseFloat(text, 64); err == nil {
		return int(n)
	}
	total, number := 0, ""
	for _, r := range text {
		switch {
		case (r >= '0' && r <= '9') || r == '.':
			number += string(r)
		case r == 'h' || r == 'm' || r == 's':
			n, err := strconv.ParseFloat(number, 64)
			if err != nil {
				return 0
			}
			total += int(n * map[rune]float64{'h': 3600, 'm': 60, 's': 1}[r])
			number = ""
		case r == ' ' || r == 'i' || r == 'n':
			// "min" and spaces between parts
		default:
			return 0
		}
	}
	return total
}

func value(f *float64) float64 {
	if f == nil {
		return 0
	}
	return *f
}

func int32Value(i *int32) int32 {
	if i == nil {
		return 0
	}
	return *i
}

func encodeCursor(started time.Time, id uuid.UUID) string {
	return base64.RawURLEncoding.EncodeToString([]byte(started.UTC().Format(time.RFC3339Nano) + "|" + id.String()))
}

func decodeCursor(cursor string) (time.Time, uuid.UUID, error) {
	raw, err := base64.RawURLEncoding.DecodeString(cursor)
	if err != nil {
		return time.Time{}, uuid.Nil, err
	}
	stamp, id, ok := strings.Cut(string(raw), "|")
	if !ok {
		return time.Time{}, uuid.Nil, fmt.Errorf("no separator")
	}
	started, err := time.Parse(time.RFC3339Nano, stamp)
	if err != nil {
		return time.Time{}, uuid.Nil, err
	}
	parsed, err := uuid.FromString(id)
	if err != nil {
		return time.Time{}, uuid.Nil, err
	}
	return started, parsed, nil
}
