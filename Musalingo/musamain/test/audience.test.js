import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = {};
await import('../public/audience.js');
const audience = window.MusalingoAudience;

test('catalog groups are validated and mapped to speaker-language courses', () => {
    const courses = { spanish: { id: 'spanish' } };
    const warnings = [];
    const originalWarn = console.warn;
    let groups;
    console.warn = message => warnings.push(message);
    try {
        groups = audience.buildCatalogGroups(courses, [
            { audience: 'For English speakers', courseIds: ['spanish', 'missing'] },
            { audience: 'Empty audience', courseIds: ['missing'] }
        ]);
        assert.deepEqual(groups, [
            { audience: 'For English speakers', courseIds: ['spanish'] }
        ]);
        assert.equal(warnings.length, 2);
    } finally {
        console.warn = originalWarn;
    }

    assert.deepEqual(
        audience.buildCourseCatalog(groups, courses),
        [{
            audience: 'For English speakers',
            speakerLanguage: 'English',
            courses: [courses.spanish]
        }]
    );
});

test('catalog search matches course and audience text', () => {
    const groups = [{
        audience: 'For English speakers',
        speakerLanguage: 'English',
        courses: [
            { id: 'spanish', name: 'Spanish', description: 'Romance language' },
            { id: 'japanese', name: 'Japanese', description: 'East Asian language' }
        ]
    }];

    assert.deepEqual(
        audience.filterCourseCatalogGroups(groups, 'english')[0].courses,
        groups[0].courses
    );
    assert.deepEqual(
        audience.filterCourseCatalogGroups(groups, 'japan')[0].courses,
        [groups[0].courses[1]]
    );
});

test('audience picker filters groups, resets after search, and closes on Escape', () => {
    const listeners = {};
    const toggleLabel = { textContent: '' };
    const audienceToggle = {
        attributes: {},
        addEventListener(type, callback) { listeners[`toggle:${type}`] = callback; },
        querySelector() { return toggleLabel; },
        setAttribute(name, value) { this.attributes[name] = value; },
        focus() { this.focused = true; }
    };
    const filterTabs = {
        hidden: true,
        addEventListener(type, callback) { listeners[`tabs:${type}`] = callback; },
        querySelectorAll() { return this.buttons; },
        set innerHTML(markup) {
            this.buttons = [...markup.matchAll(/data-filter="([^"]+)"/g)].map((match) => ({
                dataset: { filter: match[1] },
                addEventListener(type, callback) { listeners[`button:${this.dataset.filter}:${type}`] = callback; }
            }));
        }
    };
    const activeAudienceLabel = { textContent: '' };
    globalThis.document = {
        getElementById(id) {
            return {
                filterTabs,
                audienceToggle,
                activeAudienceLabel
            }[id];
        }
    };

    const groups = [{ audience: 'For English speakers' }, { audience: 'For Spanish speakers' }];
    let changes = 0;
    try {
        const picker = audience.initCatalogPicker(groups, () => { changes++; });
        listeners['toggle:click']();
        assert.equal(filterTabs.hidden, false);
        assert.equal(audienceToggle.attributes['aria-expanded'], 'true');

        listeners['button:1:click']();
        assert.deepEqual(picker.getActiveGroups(), [groups[1]]);
        assert.equal(changes, 1);
        assert.equal(audienceToggle.focused, true);
        assert.equal(picker.showAll(), true);
        assert.deepEqual(picker.getActiveGroups(), groups);

        listeners['toggle:click']();
        listeners['tabs:keydown']({ key: 'Escape' });
        assert.equal(filterTabs.hidden, true);
    } finally {
        delete globalThis.document;
    }
});
