import { test } from '../utils'

let mulberry32 = seed => () => {
    seed |= 0
    seed = seed + 0x6D2B79F5 | 0
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed)
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value

    return ((value ^ value >>> 14) >>> 0) / 4294967296
}

let shuffle = (values, random) => {
    for (let i = values.length - 1; i > 0; i--) {
        let swap = Math.floor(random() * (i + 1))
        let cached = values[i]
        values[i] = values[swap]
        values[swap] = cached
    }

    return values
}

let texts = (root, selector) => Array.from(root.querySelectorAll(selector), el => el.textContent)

test('random structural mutations always settle on the final scopes',
    [
        `
            <div id="subject" x-data="structuralStress">
                <div id="nested-ranges">
                    <template x-for="outer in outerEnd - outerStart" :key="outerStart + outer">
                        <article :data-outer="outerStart + outer">
                            <template x-for="inner in innerEnd - innerStart" :key="innerStart + inner">
                                <span class="range-item" x-text="revision + ':' + (outerStart + outer) + ':' + (innerStart + inner)"></span>
                            </template>
                        </article>
                    </template>
                </div>

                <template x-if="user">
                    <div id="conditional">
                        <template x-for="item in user.items" :key="item">
                            <span class="conditional-item" x-text="revision + ':' + item"></span>
                        </template>

                        <template x-teleport="#teleport-target">
                            <div id="teleported">
                                <template x-for="item in user.items" :key="item">
                                    <span class="teleported-item" x-text="revision + ':' + item"></span>
                                </template>
                            </div>
                        </template>
                    </div>
                </template>

                <div id="html-host" x-html="user ? html : ''"></div>
            </div>

            <div id="teleport-target"></div>
        `,
        `
            Alpine.data('structuralStress', () => ({
                revision: 0,
                outerStart: 0,
                outerEnd: 3,
                innerStart: 0,
                innerEnd: 3,
                user: { items: ['initial-1', 'initial-2'] },
                html: '<template x-for="item in user.items" :key="item"><span class="html-item" x-text="revision + &quot;:&quot; + item"></span></template>',
            }))
        `,
    ],
    ({ then }, reload, window, document) => {
        then(async () => {
            let subject = document.querySelector('#subject')
            let data = subject._x_dataStack[0]
            let seeds = [0x4851, 0xC0FFEE, 0x5EED1234, 0xDEADBEEF, 0xA11CE, 0xBADC0DE, 0xFEEDFACE, 0x12345678]

            for (let seed of seeds) {
                let random = mulberry32(seed)

                for (let step = 0; step < 100; step++) {
                    let revision = data.revision + 1
                    let outerStart = Math.floor(random() * 8)
                    let outerCount = Math.floor(random() * 7)
                    let innerStart = Math.floor(random() * 6)
                    let innerCount = Math.floor(random() * 6)
                    let user = random() < .28
                        ? null
                        : {
                            items: shuffle(
                                Array.from({ length: 10 }, (_, index) => `item-${index}`),
                                random,
                            ).slice(0, Math.floor(random() * 7)),
                        }

                    let updates = shuffle([
                        () => data.revision = revision,
                        () => data.outerStart = outerStart,
                        () => data.outerEnd = outerStart + outerCount,
                        () => data.innerStart = innerStart,
                        () => data.innerEnd = innerStart + innerCount,
                        () => data.user = user,
                    ], random)

                    if (random() < .5) {
                        await window.Alpine.transaction(async () => updates.forEach(update => update()))
                    } else {
                        updates.forEach(update => update())
                    }

                    await new Promise(window.queueMicrotask)

                    let context = `seed ${seed.toString(16)}, step ${step}`
                    let expectedRanges = []

                    for (let outer = 1; outer <= outerCount; outer++) {
                        for (let inner = 1; inner <= innerCount; inner++) {
                            expectedRanges.push(`${revision}:${outerStart + outer}:${innerStart + inner}`)
                        }
                    }

                    expect(texts(subject, '.range-item'), `nested ranges at ${context}`)
                        .to.deep.equal(expectedRanges)

                    let expectedItems = user === null
                        ? []
                        : user.items.map(item => `${revision}:${item}`)

                    expect(texts(subject, '.conditional-item'), `x-if descendants at ${context}`)
                        .to.deep.equal(expectedItems)
                    expect(texts(document, '.teleported-item'), `teleported descendants at ${context}`)
                        .to.deep.equal(expectedItems)
                    expect(texts(subject, '.html-item'), `x-html descendants at ${context}`)
                        .to.deep.equal(expectedItems)

                    expect(document.querySelector('#conditional') !== null, `x-if presence at ${context}`)
                        .to.equal(user !== null)
                    expect(document.querySelector('#teleported') !== null, `teleport presence at ${context}`)
                        .to.equal(user !== null)
                }
            }
        })
    },
)

test('nested transactions coalesce into one drain after the outermost commit',
    [
        `
            <div id="nested-tx-subject" x-data="nestedTx">
                <template x-for="outer in outerCount" :key="outer">
                    <article class="outer-row" :data-outer="outer">
                        <template x-for="inner in innerCount" :key="inner">
                            <span class="nested-tx-item" x-text="revision + ':' + outer + ':' + inner"></span>
                        </template>
                    </article>
                </template>

                <span id="nested-tx-next" x-text="nextTickSnapshot"></span>
            </div>
        `,
        `
            Alpine.data('nestedTx', () => ({
                revision: 0,
                outerCount: 2,
                innerCount: 2,
                nextTickSnapshot: 'waiting',
            }))
        `,
    ],
    ({ then }, reload, window, document) => {
        then(async () => {
            let subject = document.querySelector('#nested-tx-subject')
            let data = subject._x_dataStack[0]

            window.__nestedTx = { runs: 0, nextTickCount: -1 }

            // Counts scheduler-driven re-runs of this scope's effects. A
            // depth-aware transaction must coalesce every layer into one drain.
            window.Alpine.effect(() => {
                window.__nestedTx.runs++
                data.revision
                data.outerCount
                data.innerCount
            })

            let itemTexts = () => Array.from(
                subject.querySelectorAll('.nested-tx-item'),
                el => el.textContent,
            )

            await new Promise(window.queueMicrotask)

            expect(itemTexts(), 'initial nested ranges').to.deep.equal([
                '0:1:1', '0:1:2',
                '0:2:1', '0:2:2',
            ])

            window.__nestedTx.runs = 0

            // Writes are split around the inner transaction. The inner commit
            // must only register depth, not release a partial flush.
            await window.Alpine.transaction(async () => {
                data.revision = 1
                data.outerCount = 3

                await window.Alpine.transaction(async () => {
                    data.innerCount = 3
                })

                data.revision = 2
                data.outerCount = 4
            })

            await new Promise(window.queueMicrotask)

            let expectedRanges = []
            for (let outer = 1; outer <= 4; outer++) {
                for (let inner = 1; inner <= 3; inner++) {
                    expectedRanges.push(`2:${outer}:${inner}`)
                }
            }

            expect(itemTexts(), 'final nested ranges after nested transactions')
                .to.deep.equal(expectedRanges)

            expect(window.__nestedTx.runs, 'probe effect runs exactly once per coalesced drain')
                .to.equal(1)

            // $nextTick callbacks must observe the fully drained structural output.
            window.Alpine.nextTick(() => {
                window.__nestedTx.nextTickCount = subject.querySelectorAll('.nested-tx-item').length
                data.nextTickSnapshot = String(window.__nestedTx.nextTickCount)
            })

            await new Promise(resolve => window.setTimeout(resolve, 50))

            expect(window.__nestedTx.nextTickCount, '$nextTick sees all structural items')
                .to.equal(12)
            expect(document.querySelector('#nested-tx-next').textContent, '$nextTick snapshot binding')
                .to.equal('12')
        })
    },
)

test('a throwing scheduled effect is reported and isolated without wedging the queue',
    [
        `
            <div id="throw-subject" x-data="throwScheduling">
                <template x-for="item in items" :key="item">
                    <span class="throw-item" x-text="revision + ':' + item"></span>
                </template>

                <span id="throw-status" x-text="status"></span>
            </div>
        `,
        `
            Alpine.data('throwScheduling', () => ({
                revision: 0,
                items: ['a', 'b'],
                status: 'idle',
                throwNow: false,
            }))
        `,
    ],
    ({ then }, reload, window, document) => {
        then(async () => {
            let subject = document.querySelector('#throw-subject')
            let data = subject._x_dataStack[0]

            window.__throwProbe = { errors: [] }

            // Route Alpine's error handling to a recorder so the deliberate
            // failure does not surface as an uncaught Cypress exception.
            window.Alpine.setErrorHandler(error => {
                window.__throwProbe.errors.push(error && error.message)
            })

            window.Alpine.effect(() => {
                if (data.throwNow) throw new Error('intentional scheduled effect failure')
            })

            let itemTexts = () => Array.from(
                subject.querySelectorAll('.throw-item'),
                el => el.textContent,
            )

            await new Promise(window.queueMicrotask)

            expect(itemTexts(), 'initial items').to.deep.equal(['0:a', '0:b'])
            expect(document.querySelector('#throw-status').textContent).to.equal('idle')

            // The throwing job shares a drain with a structural update.
            await window.Alpine.transaction(async () => {
                data.throwNow = true
                data.revision = 1
                data.items = ['a', 'b', 'c']
            })

            await new Promise(window.queueMicrotask)
            await new Promise(resolve => window.setTimeout(resolve, 0))

            expect(window.__throwProbe.errors, 'throwing job goes through handleError')
                .to.deep.equal(['intentional scheduled effect failure'])

            expect(itemTexts(), 'structural jobs in the same drain still render')
                .to.deep.equal(['1:a', '1:b', '1:c'])

            // The scheduler cursor/flags were reset: later work still drains.
            data.revision = 2
            data.status = 'recovered'

            await new Promise(window.queueMicrotask)

            expect(itemTexts(), 'updates after the throw still render')
                .to.deep.equal(['2:a', '2:b', '2:c'])
            expect(document.querySelector('#throw-status').textContent, 'default jobs after the throw still run')
                .to.equal('recovered')

            expect(window.__throwProbe.errors, 'the thrown effect is not re-run by unrelated updates')
                .to.deep.equal(['intentional scheduled effect failure'])
        })
    },
)
