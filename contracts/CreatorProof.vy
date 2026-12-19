#pragma version ==0.4.3
#pragma evm-version cancun

"""
@title CreatorProof
@notice Append-only registry for SHA-256 fingerprints. A record associates
        bytes with a registering address and block time.
"""

struct Work:
    author: address
    current_version: uint256

struct Version:
    content_hash: bytes32
    previous_hash: bytes32
    recorded_at: uint256

struct Location:
    work_id: uint256
    version_number: uint256

event VersionRecorded:
    work_id: indexed(uint256)
    author: indexed(address)
    content_hash: indexed(bytes32)
    version_number: uint256
    previous_hash: bytes32
    recorded_at: uint256

# IDs and version numbers start at 1. An all-zero Location denotes no match.
work_count: public(uint256)
works: HashMap[uint256, Work]
versions: HashMap[uint256, HashMap[uint256, Version]]
locations: HashMap[bytes32, Location]

@internal
@view
def _require_new_hash(content_hash: bytes32):
    assert content_hash != empty(bytes32), "empty hash"
    assert self.locations[content_hash].work_id == 0, "hash already registered"

@internal
def _append(work_id: uint256, version_number: uint256, content_hash: bytes32, previous_hash: bytes32):
    # Only called with version 1 for a fresh ID, or the unique next version.
    recorded_at: uint256 = block.timestamp
    self.versions[work_id][version_number] = Version(
        content_hash=content_hash, previous_hash=previous_hash, recorded_at=recorded_at
    )
    self.locations[content_hash] = Location(work_id=work_id, version_number=version_number)
    log VersionRecorded(
        work_id=work_id, author=msg.sender, content_hash=content_hash,
        version_number=version_number, previous_hash=previous_hash, recorded_at=recorded_at
    )

@external
def register_work(content_hash: bytes32) -> uint256:
    self._require_new_hash(content_hash)
    work_id: uint256 = self.work_count + 1
    self.work_count = work_id
    self.works[work_id] = Work(author=msg.sender, current_version=1)
    self._append(work_id, 1, content_hash, empty(bytes32))
    return work_id

@external
def update_version(work_id: uint256, new_hash: bytes32) -> uint256:
    assert work_id > 0 and work_id <= self.work_count, "work not found"
    work: Work = self.works[work_id]
    assert work.author == msg.sender, "only original author"
    self._require_new_hash(new_hash)
    next_version: uint256 = work.current_version + 1
    previous_hash: bytes32 = self.versions[work_id][work.current_version].content_hash
    self.works[work_id].current_version = next_version
    self._append(work_id, next_version, new_hash, previous_hash)
    return next_version

@external
@view
def verify_work(content_hash: bytes32) -> Location:
    return self.locations[content_hash]

@external
@view
def get_work(work_id: uint256) -> (address, uint256, bytes32):
    assert work_id > 0 and work_id <= self.work_count, "work not found"
    work: Work = self.works[work_id]
    return work.author, work.current_version, self.versions[work_id][work.current_version].content_hash

@external
@view
def get_version(work_id: uint256, version_number: uint256) -> Version:
    assert work_id > 0 and work_id <= self.work_count, "work not found"
    assert version_number > 0 and version_number <= self.works[work_id].current_version, "version not found"
    return self.versions[work_id][version_number]
