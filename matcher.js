/* Trainable radial-basis matching layer on top of a fixed 128-D face encoder. */
(function (root) {
  'use strict';

  const DIM = 128;
  const MIN_EXAMPLES = 3;
  const MAX_EXAMPLES = 20;
  const DUPLICATE_DISTANCE = 0.035;
  const MAX_DISTANCE = 0.50;
  const MIN_GAP = 0.05;
  const SIGMA = 0.45;

  function validVector(vector) {
    return Array.isArray(vector) && vector.length === DIM && vector.every(Number.isFinite);
  }

  function distance(a, b) {
    let sum = 0;
    for (let i = 0; i < DIM; i++) sum += (a[i] - b[i]) ** 2;
    return Math.sqrt(sum);
  }

  function isDuplicate(vector, examples) {
    return examples.some(other => distance(vector, other) < DUPLICATE_DISTANCE);
  }

  function activation(a, b) {
    return Math.exp(-(distance(a, b) ** 2) / (2 * SIGMA ** 2));
  }

  function fit(people) {
    // Each example becomes one RBF center; the two strongest responses support each class.
    const classes = people.filter(person => person.examples.length >= MIN_EXAMPLES)
      .map(person => ({ id: person.id, centers: person.examples.slice() }));
    return function predict(vector) {
      const ranked = classes.map(({ id, centers }) => {
        let best = 0, next = 0;
        for (const center of centers) {
          const response = activation(vector, center);
          if (response > best) { next = best; best = response; }
          else if (response > next) next = response;
        }
        const support = best * 0.75 + next * 0.25;
        return { id, distance: SIGMA * Math.sqrt(-2 * Math.log(support)) };
      }).sort((a, b) => a.distance - b.distance);
      if (!ranked.length || ranked[0].distance > MAX_DISTANCE) return null;
      if (ranked.length > 1 && ranked[1].distance - ranked[0].distance < MIN_GAP) return null;
      return ranked[0];
    };
  }

  const api = { fit, validVector, isDuplicate, MIN_EXAMPLES, MAX_EXAMPLES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PortrettMatcher = api;
})(globalThis);
