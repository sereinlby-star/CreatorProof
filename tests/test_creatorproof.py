from hashlib import sha256
from pathlib import Path

import boa
import pytest
import vyper

CONTRACT = Path(__file__).resolve().parents[1] / "contracts" / "CreatorProof.vy"
V1, V2, V3 = (sha256(value).digest() for value in (b"first", b"second", b"third"))
ZERO = bytes(32)


@pytest.fixture
def actors():
    with boa.env.anchor():
        yield boa.load(str(CONTRACT)), *(boa.env.generate_address() for _ in range(3))


@pytest.fixture
def existing(actors):
    registry, alice, *_ = actors
    with boa.env.prank(alice):
        registry.register_work(V1)
    return actors


def test_register_emits_event_and_uses_exact_compiler(actors):
    registry, alice, *_ = actors
    assert vyper.__version__ == "0.4.3"
    with boa.env.prank(alice):
        assert registry.register_work(V1) == 1
    event, = registry.get_logs()
    assert (event.work_id, event.author, event.version_number, event.content_hash) == (1, alice, 1, V1)
    assert registry.work_count() == 1
    assert registry.get_version(1, 1).recorded_at == event.recorded_at


def test_alice_reads_her_work(existing):
    registry, alice, *_ = existing
    with boa.env.prank(alice):
        assert registry.get_work(1) == (alice, 1, V1)


def test_alice_updates(existing):
    registry, alice, *_ = existing
    with boa.env.prank(alice):
        assert registry.update_version(1, V2) == 2
    event, = registry.get_logs()
    assert event.previous_hash == V1
    assert registry.get_work(1) == (alice, 2, V2)
    assert registry.work_count() == 1


def test_bob_cannot_update(existing):
    registry, alice, bob, _ = existing
    with boa.env.prank(bob), boa.reverts("only original author"):
        registry.update_version(1, V2)
    assert registry.get_work(1) == (alice, 1, V1)
    assert registry.verify_work(V2) == (0, 0)


def test_duplicate_registration(existing):
    registry, _, _, charlie = existing
    with boa.env.prank(charlie), boa.reverts("hash already registered"):
        registry.register_work(V1)
    assert registry.work_count() == 1


def test_duplicate_update_across_works(existing):
    registry, alice, _, charlie = existing
    with boa.env.prank(charlie):
        assert registry.register_work(V2) == 2
    with boa.env.prank(alice), boa.reverts("hash already registered"):
        registry.update_version(1, V2)
    assert registry.verify_work(V2) == (2, 1)
    assert registry.get_work(1)[1:] == (1, V1)


@pytest.mark.parametrize("work_id", [0, 2])
def test_invalid_work(existing, work_id):
    registry, alice, *_ = existing
    with boa.reverts("work not found"):
        registry.get_work(work_id)
    with boa.reverts("work not found"):
        registry.get_version(work_id, 1)
    with boa.env.prank(alice), boa.reverts("work not found"):
        registry.update_version(work_id, V2)


def test_old_version_remains_identical(existing):
    registry, alice, *_ = existing
    original = registry.get_version(1, 1)
    boa.env.time_travel(seconds=60)
    with boa.env.prank(alice):
        registry.update_version(1, V2)
    assert registry.get_version(1, 1) == original
    assert registry.get_version(1, 2).recorded_at > original.recorded_at
    assert registry.verify_work(V1) == (1, 1)


def test_unregistered_hash(existing):
    registry, *_ = existing
    assert registry.verify_work(V3) == (0, 0)


def test_three_version_links(existing):
    registry, alice, *_ = existing
    with boa.env.prank(alice):
        registry.update_version(1, V2)
        registry.update_version(1, V3)
    for number, current, previous in [(1, V1, ZERO), (2, V2, V1), (3, V3, V2)]:
        version = registry.get_version(1, number)
        assert (version.content_hash, version.previous_hash) == (current, previous)
        assert registry.verify_work(current) == (1, number)


@pytest.mark.parametrize("version", [0, 2])
def test_invalid_version(existing, version):
    registry, *_ = existing
    with boa.reverts("version not found"):
        registry.get_version(1, version)


def test_empty_hash(existing):
    registry, alice, *_ = existing
    with boa.env.prank(alice):
        with boa.reverts("empty hash"):
            registry.register_work(ZERO)
        with boa.reverts("empty hash"):
            registry.update_version(1, ZERO)
    assert registry.verify_work(ZERO) == (0, 0)
    assert registry.get_work(1)[1] == 1


def test_cannot_reuse_historical_hash(existing):
    registry, alice, *_ = existing
    with boa.env.prank(alice):
        registry.update_version(1, V2)
        with boa.reverts("hash already registered"):
            registry.update_version(1, V1)
    assert registry.get_work(1)[1:] == (2, V2)
