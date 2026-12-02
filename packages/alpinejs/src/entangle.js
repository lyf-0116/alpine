import { effect, release } from './reactivity'
import { dequeueJob } from './scheduler'

export function entangle({ get: outerGet, set: outerSet }, { get: innerGet, set: innerSet }) {
    let firstRun = true
    let outerHash
    let innerHash

    let reference = effect(() => {
        let outer = outerGet()
        let inner = innerGet()

        if (firstRun) {
            innerSet(cloneIfObject(outer))
            firstRun = false
        } else {
            let outerHashLatest = hashValue(outer)
            let innerHashLatest = hashValue(inner)

            if (outerHashLatest !== outerHash) { // If outer changed...
                innerSet(cloneIfObject(outer))
            } else if (outerHashLatest !== innerHashLatest) { // If inner changed...
                outerSet(cloneIfObject(inner))
            } else { // If nothing changed...
                // Prevent an infinite loop...
            }
        }

        outerHash = hashValue(outerGet())
        innerHash = hashValue(innerGet())
    })

    return () => {
        // This effect isn't tracked in an element's _x_effects, so cleanupElement()
        // never dequeues it automatically.
        dequeueJob(reference)

        release(reference)
    }
}

// JSON.stringify drops object properties whose value is `undefined` and
// returns the primitive `undefined` for a top-level `undefined`, so the
// change detector could not tell an undefined value apart from a deleted
// key (or from the two other empty states, `null` and `''`). Tag those
// values while hashing so the comparison stays strict without ever
// disagreeing with the value that was just synced.
const UNDEFINED_HASH_TAG = '\u0000alpine:undefined'

function hashValue(value) {
    return JSON.stringify(value, (key, val) => val === undefined ? UNDEFINED_HASH_TAG : val)
}

function cloneIfObject(value) {
    if (value === null || typeof value !== 'object') return value

    if (Array.isArray(value)) {
        return value.map(item => cloneIfObject(item))
    }

    return Object.keys(value).reduce((clone, key) => {
        clone[key] = cloneIfObject(value[key])

        return clone
    }, {})
}
