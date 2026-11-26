import Base

type Ids is Data:
  NoIds{}
  Ids{id: String, tail: Ids}

def has_id(+id: String, ids: Ids) -> Bool:
  match ids:
    case NoIds{}: False{}
    case Ids{head, tail}: String.eq(id, head) || has_id(id, tail)

type Document is Data:
  Document{id: String, puzzle: String, payload: String, dependencies: Ids}

type Documents is Data:
  NoDocuments{}
  Documents{head: Document, tail: Documents}

def keep_document(same: Bool, document: Document, tail: Documents) -> Documents:
  match same:
    case True{}: tail
    case False{}: Documents{document, tail}

def without(+id: String, documents: Documents) -> Documents:
  match documents:
    case NoDocuments{}: NoDocuments{}
    case Documents{Document{+key, puzzle, payload, deps}, tail}: keep_document(String.eq(id, key), Document{key, puzzle, payload, deps}, without(id, tail))

def dependent_ids(used: Bool, id: String, tail: Ids) -> Ids:
  match used:
    case True{}: Ids{id, tail}
    case False{}: tail

def dependents(+target: String, documents: Documents) -> Ids:
  match documents:
    case NoDocuments{}: NoIds{}
    case Documents{Document{id, puzzle, payload, deps}, tail}: dependent_ids(has_id(target, deps), id, dependents(target, tail))

type Mutation is Data:
  Put{document: Document}
  Delete{id: String, puzzle: String}

def candidate(mutation: Mutation, documents: Documents) -> Documents:
  match mutation:
    case Put{Document{+id, puzzle, payload, deps}}: Documents{Document{id, puzzle, payload, deps}, without(id, documents)}
    case Delete{id, puzzle}: without(id, documents)

type Rejection is Data:
  InvalidLibrary{}
  InUse{dependents: Ids}

type Decision is Data:
  Publish{documents: Documents}
  Reject{reason: Rejection}

def checked(valid: Bool, mutation: Mutation, documents: Documents) -> Decision:
  match valid:
    case True{}: Publish{candidate(mutation, documents)}
    case False{}: Reject{InvalidLibrary{}}

def checked_delete(users: Ids, valid: Bool, id: String, puzzle: String, documents: Documents) -> Decision:
  match users:
    case NoIds{}: checked(valid, Delete{id, puzzle}, documents)
    case Ids{head, tail}: Reject{InUse{Ids{head, tail}}}

# Targets are checked in the candidate, so self references and cycles remain storable.
def target_exists(+id: String, +puzzle: String, documents: Documents) -> Bool:
  match documents:
    case NoDocuments{}: False{}
    case Documents{Document{key, kind, payload, deps}, tail}: (String.eq(id, key) && String.eq(puzzle, kind)) || target_exists(id, puzzle, tail)

def targets_exist(dependencies: Ids, +puzzle: String, +documents: Documents) -> Bool:
  match dependencies:
    case NoIds{}: True{}
    case Ids{id, tail}: target_exists(id, puzzle, documents) && targets_exist(tail, puzzle, documents)

def valid_documents(remaining: Documents, +all: Documents) -> Bool:
  match remaining:
    case NoDocuments{}: True{}
    case Documents{Document{id, puzzle, payload, deps}, tail}: targets_exist(deps, puzzle, all) && valid_documents(tail, all)

def valid_library(+documents: Documents) -> Bool:
  valid_documents(documents, documents)


def decide(+mutation: Mutation, +documents: Documents, valid: Bool) -> Decision:
  match mutation:
    case Put{+document}: checked(valid && valid_library(candidate(Put{document}, documents)), Put{document}, documents)
    case Delete{+id, puzzle}: checked_delete(dependents(id, without(id, documents)), valid, id, puzzle, documents)

# Select the original library on rejection; IO commits only a Publish result.
def settled(decision: Decision, original: Documents) -> Documents:
  match decision:
    case Publish{documents}: documents
    case Reject{reason}: original

def should_commit(decision: Decision) -> Bool:
  match decision:
    case Publish{documents}: True{}
    case Reject{reason}: False{}

type Draft is Data:
  NoDraft{}
  Draft{id: String, payload: String}

def replace_draft(changed: Bool, id: String, payload: String) -> Draft:
  match changed:
    case True{}: NoDraft{}
    case False{}: Draft{id, payload}

def incoming(draft: Draft, changed_id: String, own_receipt: Bool) -> Draft:
  match draft own_receipt:
    case draft True{}: draft
    case NoDraft{} False{}: NoDraft{}
    case Draft{+id, payload} False{}: replace_draft(String.eq(id, changed_id), id, payload)

def newer(received: Nat, stored: Nat) -> Bool:
  Nat.is_gt(received, stored)

type Delivery is Data:
  Fresh{decision: Decision}
  Replay{receipt: String}

def delivery(replayed: Bool, receipt: String, decision: Decision) -> Delivery:
  match replayed:
    case True{}: Replay{receipt}
    case False{}: Fresh{decision}

def delivery_commits(delivery: Delivery) -> Bool:
  match delivery:
    case Replay{receipt}: False{}
    case Fresh{decision}: should_commit(decision)

# The checkpoint changes only after the adapter verifies a complete newer snapshot.
def checkpoint(accepted: Bool, received: Nat, stored: Nat) -> Nat:
  match accepted:
    case True{}: received
    case False{}: stored

def snapshot_checkpoint(+received: Nat, +stored: Nat) -> Nat:
  checkpoint(newer(received, stored), received, stored)
