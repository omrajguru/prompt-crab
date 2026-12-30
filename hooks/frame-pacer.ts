const SLOWER = [1, 3, 10] as const
const LATE_TO_SLOW = 4
const GOOD_TO_RECOVER = 30

/**
 * Backs off when the app falls behind: frames that come late, several of them,
 * slow the drawing down in two steps; a run of punctual ones brings it back.
 */
export class FramePacer {
  private level = 0
  private late = 0
  private good = 0

  /** A frame asked for after `asked` ms came after `took`. */
  note(asked: number, took: number) {
    if (took > asked * 1.6 + 60) {
      this.good = 0
      this.late += 1

      if (this.late >= LATE_TO_SLOW) {
        this.late = 0
        this.level = Math.min(SLOWER.length - 1, this.level + 1)
      }

      return
    }

    this.late = Math.max(0, this.late - 0.5)
    this.good += 1

    if (this.good >= GOOD_TO_RECOVER / (this.level + 1)) {
      this.good = 0
      this.level = Math.max(0, this.level - 1)
    }
  }

  slow(pace: number) {
    // What is slow already gains nothing from being slower.
    return pace >= 1000 ? pace : pace * (SLOWER[this.level] ?? 1)
  }
}
