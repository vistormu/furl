import Base
import ./domain.bend as D
import ./LAWS.bend as L

def L.rejection_preserves_library(reason, library): {==}
def L.rejection_never_commits(reason): {==}
def L.invalid_put_never_commits(document, library): {==}
def L.protected_delete(user, tail, valid, id, puzzle, library): {==}
def L.own_ack_keeps_draft(draft, changed):
  match draft:
    case D.NoDraft{}: {==}
    case D.Draft{id, payload}: {==}
def L.replay_never_commits(receipt, decision): {==}
def L.received_put_wins(document, library): {==}
def L.foreign_winner_replaces_draft(id, payload): {==}
def L.equal_initial_snapshot_not_newer(): {==}
def L.older_snapshot_preserves_checkpoint(received, stored): {==}
def L.newer_snapshot_advances_checkpoint(received, stored): {==}
def L.missing_target_rejected(id, puzzle): {==}
def L.missing_dependency_rejected(id, tail, puzzle): {==}
def L.missing_target_put_never_commits(): {==}
def L.cross_puzzle_target_rejected(): {==}
def L.self_cycle_save_commits(): {==}
def L.dependent_blocks_deletion(): {==}
def L.stale_snapshot_keeps_checkpoint(): {==}
def L.fresh_snapshot_moves_checkpoint(): {==}
