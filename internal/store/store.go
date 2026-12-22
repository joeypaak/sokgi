// Package store saves Sessions, their Segments and the app settings in a
// SQLite database file.
//
// SQLite is a whole database engine that lives inside one file, with no
// server to run. We use modernc.org/sqlite, a translation of SQLite's C code
// into pure Go, so it needs no C compiler.
package store

import (
	"crypto/rand"
	"database/sql"
	"errors"
	"fmt"
	"time"

	_ "modernc.org/sqlite" // Registers the "sqlite" driver with database/sql.
)

// ErrNotFound is returned when a Session or Segment does not exist.
//
// Go note: errors are ordinary values. A "sentinel" error like this one lets
// callers ask `errors.Is(err, store.ErrNotFound)` instead of comparing text.
var ErrNotFound = errors.New("not found")

// Store is an open database. Its methods are safe to call from several
// goroutines at once, because database/sql manages the connection for us.
type Store struct {
	db *sql.DB
}

// Open opens (or creates) the database at path and brings its schema up to date.
// Pass ":memory:" for a throwaway database in tests.
func Open(path string) (*Store, error) {
	// The _pragma parameters run on every new connection:
	//   journal_mode(WAL): readers never block the writer.
	//   foreign_keys(1):   enforce REFERENCES ... ON DELETE CASCADE.
	//   busy_timeout:      wait up to 5 s for a lock instead of failing at once.
	dsn := "file:" + path + "?_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)"
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	// SQLite allows one writer at a time. One shared connection keeps things
	// simple and, for an app with one user, fast enough.
	db.SetMaxOpenConns(1)

	s := &Store{db: db}
	if err := s.migrate(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

// Close closes the database file.
func (s *Store) Close() error { return s.db.Close() }

// SchemaVersion reports how many migrations have run.
func (s *Store) SchemaVersion() (int, error) {
	var v int
	err := s.db.QueryRow("PRAGMA user_version").Scan(&v)
	return v, err
}

func (s *Store) migrate() error {
	current, err := s.SchemaVersion()
	if err != nil {
		return fmt.Errorf("read schema version: %w", err)
	}
	if current > len(migrations) {
		return fmt.Errorf("database schema %d is newer than this app understands (%d); update Sokgi", current, len(migrations))
	}
	for i := current; i < len(migrations); i++ {
		// A transaction makes the migration all-or-nothing: if any statement
		// fails, Rollback undoes the ones before it.
		tx, err := s.db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(migrations[i]); err != nil {
			tx.Rollback()
			return fmt.Errorf("migration %d: %w", i+1, err)
		}
		if _, err := tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", i+1)); err != nil {
			tx.Rollback()
			return err
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	for _, sql := range additions {
		if _, err := s.db.Exec(sql); err != nil {
			return fmt.Errorf("add table: %w", err)
		}
	}
	return nil
}

// DataVersion changes whenever *another* connection commits a write. The app
// polls it to notice when a second Sokgi window or process changed the data.
func (s *Store) DataVersion() (int64, error) {
	var v int64
	err := s.db.QueryRow("PRAGMA data_version").Scan(&v)
	return v, err
}

// NewID returns a random UUID (version 4), like "1b4e28ba-2fa1-41d2-883f-0016d3cca427".
//
// It is 16 random bytes with two fields set to mark the version, printed
// in the usual 8-4-4-4-12 hex groups. The odds of two ever colliding are
// so small that we can treat every id as unique.
func NewID() string {
	var b [16]byte
	_, _ = rand.Read(b[:])      // crypto/rand never fails on supported systems.
	b[6] = (b[6] & 0x0f) | 0x40 // version 4
	b[8] = (b[8] & 0x3f) | 0x80 // RFC 4122 variant
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:16])
}

// now is the current time in the format we store: RFC 3339 in UTC.
func now() string { return time.Now().UTC().Format(time.RFC3339Nano) }
