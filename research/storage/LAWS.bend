import Base
import ./domain.bend as D

law rejection_preserves_library:
  for reason: D.Rejection
  for +library: D.Documents
  {D.settled(D.Reject{reason}, library) == library : D.Documents}

law rejection_never_commits:
  for reason: D.Rejection
  {D.should_commit(D.Reject{reason}) == False{} : Bool}

law invalid_put_never_commits:
  for document: D.Document
  for library: D.Documents
  {D.should_commit(D.decide(D.Put{document}, library, False{})) == False{} : Bool}

law protected_delete:
  for user: String
  for tail: D.Ids
  for valid: Bool
  for id: String
  for puzzle: String
  for library: D.Documents
  {D.should_commit(D.checked_delete(D.Ids{user, tail}, valid, id, puzzle, library)) == False{} : Bool}

law own_ack_keeps_draft:
  for +draft: D.Draft
  for changed: String
  {D.incoming(draft, changed, True{}) == draft : D.Draft}

law replay_never_commits:
  for receipt: String
  for decision: D.Decision
  {D.delivery_commits(D.delivery(True{}, receipt, decision)) == False{} : Bool}
