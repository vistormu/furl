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

law received_put_wins:
  for +document: D.Document
  for +library: D.Documents
  {D.settled(D.checked(True{}, D.Put{document}, library), library) == D.candidate(D.Put{document}, library) : D.Documents}

law foreign_winner_replaces_draft:
  for id: String
  for payload: String
  {D.replace_draft(True{}, id, payload) == D.NoDraft{} : D.Draft}

law equal_initial_snapshot_not_newer:
  {D.newer(0n, 0n) == False{} : Bool}

law older_snapshot_preserves_checkpoint:
  for received: Nat
  for +stored: Nat
  {D.checkpoint(False{}, received, stored) == stored : Nat}

law newer_snapshot_advances_checkpoint:
  for +received: Nat
  for stored: Nat
  {D.checkpoint(True{}, received, stored) == received : Nat}

law missing_target_rejected:
  for id: String
  for puzzle: String
  {D.target_exists(id, puzzle, D.NoDocuments{}) == False{} : Bool}

law missing_dependency_rejected:
  for id: String
  for tail: D.Ids
  for puzzle: String
  {D.targets_exist(D.Ids{id, tail}, puzzle, D.NoDocuments{}) == False{} : Bool}

law missing_target_put_never_commits:
  {D.should_commit(D.decide(D.Put{D.Document{"entry", "3x3x3", "raw", D.Ids{"missing", D.NoIds{}}}}, D.NoDocuments{}, True{})) == False{} : Bool}

law cross_puzzle_target_rejected:
  {D.target_exists("target", "3x3x3", D.Documents{D.Document{"target", "other", "raw", D.NoIds{}}, D.NoDocuments{}}) == False{} : Bool}

law self_cycle_save_commits:
  {D.should_commit(D.decide(D.Put{D.Document{"entry", "3x3x3", "$self", D.Ids{"entry", D.NoIds{}}}}, D.NoDocuments{}, True{})) == True{} : Bool}

law dependent_blocks_deletion:
  {D.should_commit(D.decide(D.Delete{"target", "3x3x3"}, D.Documents{D.Document{"user", "3x3x3", "raw", D.Ids{"target", D.NoIds{}}}, D.NoDocuments{}}, True{})) == False{} : Bool}

law stale_snapshot_keeps_checkpoint:
  {D.snapshot_checkpoint(1n, 2n) == 2n : Nat}

law fresh_snapshot_moves_checkpoint:
  {D.snapshot_checkpoint(3n, 2n) == 3n : Nat}
