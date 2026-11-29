let tickStack = []

let activeHolds = new Set

export function nextTick(callback = () => {}, owner, root) {
    let tick = {
        callback,
        owner,
        root,
        holds: new Set,
        done: false,
        resolve: () => {},
    }

    activeHolds.forEach(hold => associateHold(hold, tick))

    tickStack.push(tick)

    queueMicrotask(() => {
        if (! tick.holds.size) setTimeout(() => releaseNextTicks())
    })

    return new Promise(res => tick.resolve = res)
}

export function releaseNextTicks(hold) {
    if (hold && hold.active) {
        hold.active = false

        activeHolds.delete(hold)

        tickStack.forEach(tick => tick.holds.delete(hold))
    }

    flushNextTicks()
}

export function holdNextTicks(owner) {
    let hold = { owner, active: true }

    activeHolds.add(hold)

    tickStack.forEach(tick => associateHold(hold, tick))

    return hold
}

function associateHold(hold, tick) {
    if (! hold.active || tick.done) return

    if (isTickOwnedBy(tick, hold.owner)) tick.holds.add(hold)
}

function isTickOwnedBy(tick, holdOwner) {
    if (! tick.owner || ! holdOwner) return true

    let boundary = closestTransition(tick.owner) || tick.root || tick.owner

    return boundary === holdOwner || boundary.contains(holdOwner)
}

function closestTransition(el) {
    while (el) {
        if (el._x_transition || el._x_transitioning) return el

        if (el._x_teleportBack) {
            el = el._x_teleportBack
        } else if (typeof ShadowRoot === 'function' && el.parentNode instanceof ShadowRoot) {
            el = el.parentNode.host
        } else {
            el = el.parentElement
        }
    }
}

function flushNextTicks() {
    for (let i = 0; i < tickStack.length; i++) {
        let tick = tickStack[i]

        if (tick.holds.size) continue

        tickStack.splice(i, 1)
        tick.done = true

        tick.callback()
        tick.resolve()

        i--
    }
}
