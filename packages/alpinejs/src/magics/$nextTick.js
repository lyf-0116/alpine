import { nextTick } from '../nextTick'
import { magic } from '../magics'
import { closestRoot } from '../lifecycle'

magic('nextTick', el => (callback = () => {}) => nextTick(callback, el, closestRoot(el)))
