import { useLocalSearchParams } from 'expo-router'
import { resolveRouteParams } from '../../core/navigation/routes'
import { ProfileScreen } from '../../features/profile/ProfileScreen'

/**
 * The login from this route, never the focused one: after a fold the profile can mount under a
 * photo opened over it. Through the params kept for the route, as a login with a `%` in it does not
 * survive the path's decoding. Keyed by it, so another login gets a model of its own.
 */
export default function ProfileRoute() {
	const { login } = resolveRouteParams<{ login: string }>(useLocalSearchParams())
	return <ProfileScreen key={login} login={login} />
}
