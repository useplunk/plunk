import {Authentik} from './Authentik.js';
import {Github} from './Github.js';
import {Google} from './Google.js';
import {ChildControllers, Controller} from '../../utils/routing.js';

@Controller('oauth')
@ChildControllers([new Google(), new Github(), new Authentik()])
export class Oauth {}
