package exercise

import (
	"cmp"
	"context"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/gofrs/uuid/v5"
	"github.com/zanmato/plonkout/server/internal/exercise/exercisedb"
	"github.com/zanmato/plonkout/server/internal/platform/api"
	"github.com/zanmato/plonkout/server/internal/workout"
)

// History is every time one exercise was logged, newest first.
type History struct {
	Name    string         `json:"name" doc:"The name as it was asked for."`
	Entries []HistoryEntry `json:"entries"`
}

// HistoryEntry is the exercise as logged in one workout.
type HistoryEntry struct {
	WorkoutID   uuid.UUID            `json:"workoutId"`
	WorkoutName string               `json:"workoutName"`
	Started     time.Time            `json:"started"`
	Intensity   *string              `json:"intensity" enum:"heavy,light"`
	Sets        []workout.WorkoutSet `json:"sets"`
}

// History returns the logged history of each named exercise, matched without
// regard to case, skipping excludeID.
func (s *Service) History(ctx context.Context, names []string, excludeID *uuid.UUID) ([]History, error) {
	out := make([]History, len(names))
	index := make(map[string][]int, len(names))
	keys := make([]string, 0, len(names))
	for i, name := range names {
		out[i] = History{Name: name, Entries: []HistoryEntry{}}
		key := strings.ToLower(strings.TrimSpace(name))
		if _, seen := index[key]; !seen {
			keys = append(keys, key)
		}
		index[key] = append(index[key], i)
	}
	if len(keys) == 0 {
		return out, nil
	}

	rows, err := s.q.HistoryEntries(ctx, exercisedb.HistoryEntriesParams{Names: keys, ExcludeID: excludeID})
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, row := range rows {
		ids[i] = row.WorkoutExerciseID
	}
	setRows, err := s.q.HistorySets(ctx, ids)
	if err != nil {
		return nil, err
	}
	sets := make(map[uuid.UUID][]workout.WorkoutSet, len(rows))
	for _, row := range setRows {
		sets[row.WorkoutExerciseID] = append(sets[row.WorkoutExerciseID], workout.WorkoutSet{
			Type: row.Type, Weight: row.Weight, Distance: row.Distance, Reps: row.Reps, Time: row.Time,
			RPE: row.Rpe, Arm: row.Arm, Notes: row.Notes, TargetID: row.TargetID, TargetSeq: row.TargetSeq,
			Done: row.Done,
		})
	}
	for _, row := range rows {
		entry := HistoryEntry{
			WorkoutID: row.WorkoutID, WorkoutName: row.WorkoutName, Started: row.Started,
			Intensity: row.Intensity, Sets: sets[row.WorkoutExerciseID],
		}
		if entry.Sets == nil {
			entry.Sets = []workout.WorkoutSet{}
		}
		for _, i := range index[row.Key] {
			out[i].Entries = append(out[i].Entries, entry)
		}
	}
	return out, nil
}

// Records are the standing rep maxes of every exercise.
type Records struct {
	Years     []int             `json:"years" doc:"Years a standing record was set in, newest first."`
	Exercises []ExerciseRecords `json:"exercises"`
}

// ExerciseRecords are the standing records of one exercise.
type ExerciseRecords struct {
	ExerciseID *uuid.UUID  `json:"exerciseId,omitempty"`
	Name       string      `json:"name"`
	SingleArm  bool        `json:"singleArm" doc:"Records are kept per arm."`
	Records    []RepRecord `json:"records" doc:"By rep count, then arm."`
}

// RepRecord is the heaviest weight done for a rep count or more, on one arm.
// A rep count only has a record when a set of exactly that many reps holds
// it, so a heavier set for more reps hides the rows it beats.
type RepRecord struct {
	Reps      int32     `json:"reps"`
	Arm       string    `json:"arm" enum:",left,right" doc:"left or right, empty for sets of both arms or no arm."`
	Weight    float64   `json:"weight"`
	Date      time.Time `json:"date" doc:"When the workout that set it started."`
	WorkoutID uuid.UUID `json:"workoutId"`
}

// Records returns the standing rep max records. With a year, only the rep
// counts that had a record set that year, along with the other arm's record
// for the same rep count, whenever that was set. Years are calendar years in
// loc.
//
// A set of both arms or of no arm counts for either arm, like the editor's arm
// compatibility. An exercise done one arm at a time lists its records per
// arm, the others one record per rep count.
func (s *Service) Records(ctx context.Context, year int, loc *time.Location) (Records, error) {
	rows, err := s.q.WeightedWorkingSets(ctx)
	if err != nil {
		return Records{}, err
	}

	type exercise struct {
		ExerciseRecords
		// standing holds the current record per arm and rep count.
		standing map[string]map[int32]RepRecord
	}
	byKey := map[string]*exercise{}
	var order []string
	for _, row := range rows {
		e, ok := byKey[row.Key]
		if !ok {
			e = &exercise{standing: map[string]map[int32]RepRecord{}}
			byKey[row.Key] = e
			order = append(order, row.Key)
		}
		// The latest spelling, and the link to the list if any logging has one.
		e.Name = row.Name
		if row.ExerciseID != nil {
			e.ExerciseID = row.ExerciseID
		}
		if workout.ArmKey(row.Arm) != "" {
			e.SingleArm = true
		}
		for _, arm := range workout.RecordArms(row.Arm) {
			standing := e.standing[arm]
			if standing == nil {
				standing = map[int32]RepRecord{}
				e.standing[arm] = standing
			}
			if !beats(standing, row.Weight, row.Reps) {
				continue
			}
			for reps, held := range standing {
				if reps < row.Reps && held.Weight <= row.Weight {
					delete(standing, reps)
				}
			}
			standing[row.Reps] = RepRecord{
				Reps: row.Reps, Arm: arm, Weight: row.Weight, Date: row.Started, WorkoutID: row.WorkoutID,
			}
		}
	}

	out := Records{Years: []int{}, Exercises: []ExerciseRecords{}}
	years := map[int]bool{}
	for _, key := range order {
		e := byKey[key]
		var all []RepRecord
		for arm, standing := range e.standing {
			// Per arm for one arm exercises, as a whole for the rest
			if (arm != "") != e.SingleArm {
				continue
			}
			for _, record := range standing {
				all = append(all, record)
				years[record.Date.In(loc).Year()] = true
			}
		}
		if year != 0 {
			setThatYear := map[int32]bool{}
			for _, record := range all {
				if record.Date.In(loc).Year() == year {
					setThatYear[record.Reps] = true
				}
			}
			all = slices.DeleteFunc(all, func(r RepRecord) bool { return !setThatYear[r.Reps] })
		}
		if len(all) == 0 {
			continue
		}
		slices.SortFunc(all, func(a, b RepRecord) int {
			return cmp.Or(cmp.Compare(a.Reps, b.Reps), cmp.Compare(a.Arm, b.Arm))
		})
		e.Records = all
		out.Exercises = append(out.Exercises, e.ExerciseRecords)
	}
	slices.SortFunc(out.Exercises, func(a, b ExerciseRecords) int {
		return cmp.Compare(strings.ToLower(a.Name), strings.ToLower(b.Name))
	})
	for y := range years {
		out.Years = append(out.Years, y)
	}
	slices.SortFunc(out.Years, func(a, b int) int { return cmp.Compare(b, a) })
	return out, nil
}

// beats says whether a set is heavier than every standing record done for as
// many reps or more.
func beats(standing map[int32]RepRecord, weight float64, reps int32) bool {
	for held, record := range standing {
		if held >= reps && record.Weight >= weight {
			return false
		}
	}
	return true
}

// registerHistory declares the history and records operations.
func registerHistory(reg *api.Registry, s *Service) {
	api.Register(reg, api.Op{
		ID: "get-exercise-history", Method: http.MethodGet, Path: "/exercises/history",
		Summary: "Every time some exercises were logged",
		Description: "For each name, every workout that logged it, newest first, with its sets. Names match " +
			"without regard to case. Used for last time, records and % of max while logging.",
		Tags: []string{"exercises"},
	}, func(ctx context.Context, in *struct {
		Names     []string  `query:"name,explode" required:"true" minItems:"1" maxItems:"50" doc:"An exercise name, repeat for more."`
		ExcludeID uuid.UUID `query:"excludeWorkoutId" required:"false" doc:"Leave this workout out, usually the one being edited."`
	}) (*struct{ Body []History }, error) {
		var exclude *uuid.UUID
		if in.ExcludeID != uuid.Nil {
			exclude = &in.ExcludeID
		}
		history, err := s.History(ctx, in.Names, exclude)
		if err != nil {
			return nil, err
		}
		return &struct{ Body []History }{Body: history}, nil
	})

	api.Register(reg, api.Op{
		ID: "get-records", Method: http.MethodGet, Path: "/exercises/records",
		Summary: "Rep max records",
		Description: "Per exercise, rep count and arm, the heaviest weight done for that many reps or more, " +
			"from working sets. With a year, only rep counts with a record set that year.",
		Tags: []string{"exercises"}, Errors: []int{http.StatusUnprocessableEntity},
	}, func(ctx context.Context, in *struct {
		Year int    `query:"year" required:"false" minimum:"1900" maximum:"3000" doc:"Only records set this calendar year, in tz."`
		TZ   string `query:"tz" required:"false" maxLength:"64" doc:"The IANA time zone years are counted in, e.g. Europe/Stockholm. UTC when left out."`
	}) (*struct{ Body Records }, error) {
		loc := time.UTC
		if in.TZ != "" {
			var err error
			// Local would be the server's own zone, never the user's.
			if loc, err = time.LoadLocation(in.TZ); err != nil || in.TZ == "Local" {
				return nil, api.Errorf(http.StatusUnprocessableEntity, "invalid_time_zone", "%q is not an IANA time zone", in.TZ)
			}
		}
		records, err := s.Records(ctx, in.Year, loc)
		if err != nil {
			return nil, err
		}
		return &struct{ Body Records }{Body: records}, nil
	})
}
