// Pure geometry and selector mapping. Works in both Node and a browser.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.XArmSimulator = api;
})(globalThis, function () {
  'use strict';

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  function qmul(a, b) {
    return [a[0]*b[0]-a[1]*b[1]-a[2]*b[2]-a[3]*b[3],
      a[0]*b[1]+a[1]*b[0]+a[2]*b[3]-a[3]*b[2],
      a[0]*b[2]-a[1]*b[3]+a[2]*b[0]+a[3]*b[1],
      a[0]*b[3]+a[1]*b[2]-a[2]*b[1]+a[3]*b[0]];
  }
  function qrot(q, v) {
    const u = [q[1], q[2], q[3]], s = q[0];
    const dot = u[0]*v[0] + u[1]*v[1] + u[2]*v[2];
    const cross = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const uu = u[0]*u[0] + u[1]*u[1] + u[2]*u[2];
    return [0, 1, 2].map(i => 2*dot*u[i] + (s*s-uu)*v[i] + 2*s*cross[i]);
  }
  const compose = (parent, pos, quat) => ({p:add(parent.p, qrot(parent.q, pos)), q:qmul(parent.q, quat)});
  const pointAt = (pose, p) => add(pose.p, qrot(pose.q, p));
  function axisQuat(axis, angle) {
    const half = angle / 2, sin = Math.sin(half);
    return [Math.cos(half), axis[0]*sin, axis[1]*sin, axis[2]*sin];
  }

  function createSimulator(model) {
    if (!model || !Array.isArray(model.nodes) || !model.clouds || !Number.isInteger(model.levelCount) || model.levelCount < 2)
      throw new Error('Invalid model data');
    const count = model.levelCount;
    const joints = {};
    function visit(nodes) {
      for (const node of nodes) {
        if (node.joint) joints[node.joint.name] = node.joint;
        visit(node.children || []);
      }
    }
    visit(model.nodes);
    for (const name of ['joint2', 'joint3', 'joint5'])
      if (!joints[name] || !Array.isArray(joints[name].range)) throw new Error(`Missing ${name} range`);

    function checkLevel(level, name) {
      if (!Number.isInteger(level) || level < 0 || level >= count)
        throw new RangeError(`${name} must be an integer from 0 to ${count - 1}`);
    }
    function levelAngle(joint, level) {
      checkLevel(level, `J${joint}`);
      const range = joints[`joint${joint}`]?.range;
      if (!range) throw new RangeError(`Unsupported joint J${joint}`);
      // J5's selector counts opposite to its physical joint angle.
      const physicalLevel = joint === 5 ? count - 1 - level : level;
      return range[0] + (range[1] - range[0]) * physicalLevel / (count - 1);
    }
    const shownLevel = level => count - 1 - level;
    const pointNumber = (j2, j3) => j2 * count + j3 + 1;
    function forward(radians, options, metadata) {
      const includeParts = options.includeParts !== false;
      const result = {point:metadata.point, levels:metadata.levels,
        displayedLevels:metadata.displayedLevels,
        radians, joints:{}, sites:{}, minMovingZ:Infinity};
      if (includeParts) result.parts = [];
      function walk(node, parent) {
        let frame = compose(parent, node.pos, node.quat);
        if (node.joint) {
          const name = node.joint.name;
          const angle = radians[name] || 0;
          const origin = pointAt(frame, node.joint.pos);
          if (/^joint[1-6]$/.test(name)) result.joints[name] = origin;
          if (angle !== 0) {
            const rotation = axisQuat(node.joint.axis, angle);
            const shift = qrot(frame.q, add(node.joint.pos, qrot(rotation, node.joint.pos.map(v => -v))));
            frame = {p:add(frame.p, shift), q:qmul(frame.q, rotation)};
          }
        }
        for (const site of node.sites || []) result.sites[site.name] = pointAt(frame, site.pos);
        // Steering only needs joint origins and the tool center.
        for (const geom of options.jointsOnly ? [] : node.meshes) {
          const geomFrame = compose(frame, geom.pos, geom.quat);
          const cloud = model.clouds[geom.name];
          if (!cloud) throw new Error(`Missing mesh cloud: ${geom.name}`);
          const points = cloud.map(p => pointAt(geomFrame, p));
          if (node.name !== 'link_base')
            for (const p of points) result.minMovingZ = Math.min(result.minMovingZ, p[2]);
          if (includeParts) result.parts.push({name:geom.name, points,
            origin:geomFrame.p, quat:geomFrame.q});
        }
        for (const child of node.children) walk(child, frame);
      }
      for (const node of model.nodes) walk(node, {p:[0,0,0], q:[1,0,0,0]});
      result.j5Height = result.joints.joint5[2];
      result.tcpHeight = result.sites.link_tcp?.[2] ?? null;
      return result;
    }
    function pose(levels, options = {}) {
      const {j2, j3, j5} = levels;
      checkLevel(j2, 'j2'); checkLevel(j3, 'j3'); checkLevel(j5, 'j5');
      const radians = {joint1:0, joint2:levelAngle(2,j2), joint3:levelAngle(3,j3),
        joint4:0, joint5:levelAngle(5,j5), joint6:0};
      return forward(radians,options,{point:pointNumber(j2,j3),levels:{j2,j3,j5},
        displayedLevels:{J2:shownLevel(j2),J3:shownLevel(j3),J5:j5}});
    }
    function poseRadians(angles = {}, options = {}) {
      const radians = {joint1:0,joint2:0,joint3:0,joint4:0,joint5:0,joint6:0};
      for (const [name,angle] of Object.entries(angles)) {
        if (!(name in radians) || !Number.isFinite(angle))
          throw new RangeError(`Invalid joint angle: ${name}`);
        radians[name]=angle;
      }
      return forward(radians,options,{point:null,levels:null,displayedLevels:null});
    }
    function fromPoint(point, j5 = 15, options = {}) {
      if (!Number.isInteger(point) || point < 1 || point > count * count)
        throw new RangeError(`point must be an integer from 1 to ${count * count}`);
      const n = point - 1;
      return pose({j2:Math.floor(n / count), j3:n % count, j5}, options);
    }
    function sweep(j5 = 15) {
      checkLevel(j5, 'j5');
      return Array.from({length:count * count}, (_, i) => fromPoint(i + 1, j5, {includeParts:false}));
    }
    return {count, levelAngle, shownLevel, pointNumber, pose, poseRadians, fromPoint, sweep};
  }
  return {createSimulator};
});
