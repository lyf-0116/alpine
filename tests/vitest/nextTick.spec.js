import { describe, expect, it } from 'vitest'
import { holdNextTicks, nextTick, releaseNextTicks } from '../../packages/alpinejs/src/nextTick'

function element(parent = null) {
    return {
        parentElement: parent,
        contains(node) {
            while (node) {
                if (node === this) return true

                node = node.parentElement
            }

            return false
        },
    }
}

describe('nextTick holds', () => {
    it('releases only the callbacks owned by the released transition', () => {
        let root = element()
        let outer = element(root)
        let inner = element(outer)

        outer._x_transition = {}
        inner._x_transition = {}

        let outerHold = holdNextTicks(outer)
        let innerHold = holdNextTicks(inner)
        let calls = []

        nextTick(() => calls.push('outer'), outer, root)
        nextTick(() => calls.push('inner'), inner, root)
        nextTick(() => calls.push('global'))

        releaseNextTicks(innerHold)

        expect(calls).toEqual(['inner'])

        releaseNextTicks(outerHold)

        expect(calls).toEqual(['inner', 'outer', 'global'])
    })

    it('does not let an unrelated transition release a held callback', () => {
        let root = element()
        let left = element(root)
        let right = element(root)

        left._x_transition = {}
        right._x_transition = {}

        let leftHold = holdNextTicks(left)
        let rightHold = holdNextTicks(right)
        let calls = []

        nextTick(() => calls.push('left'), left, root)

        releaseNextTicks(rightHold)

        expect(calls).toEqual([])

        releaseNextTicks(leftHold)

        expect(calls).toEqual(['left'])
    })
})
