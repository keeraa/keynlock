import { createCartoonFilter as createSharedFilter } from '../../../../../core/rendering/illustration/cartoon-filter.js';
export function createCartoonFilter(options) {
 return createSharedFilter({...options, profile: 'locks'});
}
