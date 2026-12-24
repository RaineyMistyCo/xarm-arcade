const assert=require('node:assert/strict');
const {createThrowVelocitySampler}=require('../src/throw_velocity');

const sampler=createThrowVelocitySampler();
sampler.push(1000,0,0);
sampler.push(1016,0.08,0.16);
sampler.push(1032,0.16,0.32);
assert.deepEqual(sampler.velocity(1035),{x:5,z:10});
assert.deepEqual(sampler.velocity(1200),{x:0,z:0});

sampler.reset();
sampler.push(2000,0,0);
sampler.push(2016,0,0.4);
assert.equal(sampler.velocity(2020).z,25);
assert.equal(sampler.push(2032,0,100),false);
assert.deepEqual(sampler.velocity(2035),{x:0,z:0});

sampler.reset();
sampler.push(3000,0,0);
assert.equal(sampler.push(3000,0,0.1),false);
assert.deepEqual(sampler.velocity(3001),{x:0,z:0});
console.log('Throw velocity sampling and anomaly checks OK');
