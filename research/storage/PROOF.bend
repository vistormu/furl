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
