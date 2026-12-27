import RoadTripPlanner from '../components/RoadTripPlanner';
import { withSimple } from '../components/SimplePages';
import { SimpleRoadTrip } from '../components/SimplePagesMore';

/** Road trip hotels: the best StayOdds hotels for every night of a drive (opened from Explore). */
export default withSimple('roadtrip', RoadTripPlanner, SimpleRoadTrip, (p) => [p.from, p.to, p.own].filter(Boolean).join('|'), true);
