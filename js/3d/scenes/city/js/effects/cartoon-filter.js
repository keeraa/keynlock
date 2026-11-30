import { createCartoonFilter as createSharedFilter } from '../../vendor/shared-rendering/illustration/cartoon-filter.js';
export function createCartoonFilter(options) {
 return createSharedFilter({...options, profile: 'city'});
}
export function createCityMapDrawing(options) {
 return createSharedFilter({...options, profile: 'city-map'});
}
