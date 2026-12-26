// Every industry says what kind it is: a producer yields cargo (and some grow on a cargo delivered to them, as farms on
// fertiliser), a mill takes cargo and makes another of it. Its name is with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INDUSTRY, ECONOMIES, CARGO, isMill, yieldsOf, usesOf, industryName } from '../src/economy.js';

test('each industry is a producer or a mill, with only the fields of its kind', () => {
  for (const [type, spec] of Object.entries(INDUSTRY)) {
    assert.ok(['producer', 'mill'].includes(spec.kind), `${type}: ${spec.kind}`);
    assert.equal(typeof industryName(type), 'string', type);
    if (spec.kind === 'producer') {
      assert.ok(Object.keys(spec.yields).length && Object.keys(spec.yields).every(cargo => CARGO[cargo]), `${type} yields cargo`);
      assert.equal(spec.takes, undefined, type); assert.equal(spec.makes, undefined, type);
      if (spec.grows) assert.ok(CARGO[spec.grows], type);
    } else {
      assert.ok(spec.takes.length && spec.takes.every(cargo => CARGO[cargo]) && CARGO[spec.makes], `${type} takes and makes cargo`);
      assert.equal(spec.yields, undefined, type); assert.equal(spec.grows, undefined, type);
    }
  }
});

test('the farm of livestock is a Cattle Farm; the port is a port', () => {
  assert.equal(industryName('cattlefarm'), 'Cattle Farm');
  assert.deepEqual(INDUSTRY.cattlefarm.yields, { livestock: 2 });
  assert.equal(industryName('port'), 'Port');
  assert.equal(INDUSTRY.farm, undefined);
  assert.equal(INDUSTRY.harbour, undefined);
  for (const eco of Object.values(ECONOMIES)) assert.ok(eco.industries.every(type => INDUSTRY[type]));
});

test('what a station near an industry hands over to it: a mill what it takes, a farm the fertiliser it grows on', () => {
  assert.equal(isMill('steelmill'), true);
  assert.equal(isMill('coalmine'), false);
  assert.deepEqual(usesOf('steelmill'), ['coal']);
  assert.deepEqual(usesOf('grainfarm'), ['fertiliser']);
  assert.deepEqual(usesOf('coalmine'), []);
  assert.deepEqual(yieldsOf('steelmill'), {});
  assert.deepEqual(yieldsOf('port'), { cotton: 2.5, nitrate: 2 });
});
