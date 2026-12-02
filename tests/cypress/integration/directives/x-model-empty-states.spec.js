import { haveData, haveValue, html, test } from '../../utils'

test('x-model writes null back when clearing a null-backed text input',
    html`
    <div x-data="{ foo: null }">
        <input id="input" type="text" x-model="foo">
    </div>
    `,
    ({ get }) => {
        get('#input').should(haveValue(''))

        get('#input').type('abc').clear()
        get('[x-data]').should(haveData('foo', null))
        get('#input').should(haveValue(''))

        // Clearing the already-empty box again must not collapse null to ''.
        get('#input').clear()
        get('[x-data]').should(haveData('foo', null))
    }
)

test('x-model preserves undefined and empty-string identities when cleared',
    html`
    <div x-data="{ unset: undefined, empty: '' }">
        <input id="unset" type="text" x-model="unset">
        <input id="empty" type="text" x-model="empty">
    </div>
    `,
    ({ get }) => {
        get('#unset').type('x').clear()
        get('[x-data]').should(haveData('unset', undefined))
        get('#unset').should(haveValue(''))

        get('#empty').type('x').clear()
        get('[x-data]').should(haveData('empty', ''))
        get('#empty').should(haveValue(''))
    }
)

test('the state written on clear follows the latest external empty write',
    html`
    <div x-data="{ foo: null }">
        <input id="input" type="text" x-model="foo">
        <button id="setEmpty" type="button" @click="foo = ''">set empty string</button>
        <button id="setNull" type="button" @click="foo = null">set null</button>
        <button id="setUndef" type="button" @click="foo = undefined">set undefined</button>
    </div>
    `,
    ({ get }) => {
        get('#input').type('a').clear()
        get('[x-data]').should(haveData('foo', null))

        get('#setEmpty').click()
        get('#input').should(haveValue(''))
        get('#input').type('a').clear()
        get('[x-data]').should(haveData('foo', ''))

        get('#setNull').click()
        get('#input').should(haveValue(''))
        get('#input').type('a').clear()
        get('[x-data]').should(haveData('foo', null))

        get('#setUndef').click()
        get('#input').should(haveValue(''))
        get('#input').type('a').clear()
        get('[x-data]').should(haveData('foo', undefined))
    }
)

test('x-modelable propagates the null empty state through entanglement',
    html`
    <div x-data="{ outer: null }">
        <div id="comp" x-data="{ inner: '' }" x-modelable="inner" x-model="outer">
            <input id="inner" type="text" x-model="inner">
        </div>
    </div>
    `,
    ({ get }) => {
        get('#inner').should(haveValue(''))
        get('#comp').should(haveData('inner', null))
        get('[x-data]').should(haveData('outer', null))

        get('#inner').type('abc').clear()
        get('#comp').should(haveData('inner', null))
        get('[x-data]').should(haveData('outer', null))
        get('#inner').should(haveValue(''))
    }
)

test('x-modelable keeps an untouched undefined inner state distinct',
    html`
    <div x-data="{ outer: undefined }">
        <div id="comp" x-data="{ inner: undefined }" x-modelable="inner" x-model="outer">
            <input id="inner" type="text" x-model="inner">
        </div>
    </div>
    `,
    ({ get }) => {
        get('#inner').should(haveValue(''))
        get('#comp').should(haveData('inner', undefined))
        get('[x-data]').should(haveData('outer', undefined))

        get('#inner').type('x').clear()
        get('#comp').should(haveData('inner', undefined))
        get('[x-data]').should(haveData('outer', undefined))
        get('#inner').should(haveValue(''))
    }
)

test('entangle keeps undefined-valued object keys in sync without looping',
    html`
    <div x-data="{ outer: { name: 'a', missing: undefined } }">
        <div id="ent" x-data="{ inner: { name: 'b' } }"
             x-init="window.__releaseEmptyEntangle = Alpine.entangle(
                 { get: () => outer, set: value => outer = value },
                 { get: () => inner, set: value => inner = value }
             )">
        </div>
    </div>
    `,
    ({ get }) => {
        get('#ent').then(([el]) => {
            expect(el._x_dataStack[0].inner.name).to.equal('a')
            expect(Object.prototype.hasOwnProperty.call(el._x_dataStack[0].inner, 'missing')).to.equal(true)
            expect(el._x_dataStack[0].inner.missing).to.equal(undefined)
        })
    }
)

test('dotted x-model expressions keep their empty identity through the undefined fold',
    html`
    <div x-data="{ form: { name: undefined, note: null, label: '' } }">
        <input id="name" type="text" x-model="form.name">
        <input id="note" type="text" x-model="form.note">
        <input id="label" type="text" x-model="form.label">
    </div>
    `,
    ({ get }) => {
        get('#name').type('a').clear()
        get('#note').type('a').clear()
        get('#label').type('a').clear()

        get('[x-data]').then(([el]) => {
            let form = el._x_dataStack[0].form
            expect(form.name).to.equal(undefined)
            expect(form.note).to.equal(null)
            expect(form.label).to.equal('')
        })
    }
)
