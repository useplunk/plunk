import {ChildControllers, Controller} from '@overnightjs/core';

import {Authentik} from './Authentik.js';
import {Github} from './Github.js';
import {Google} from './Google.js';

@Controller('oauth')
@ChildControllers([new Google(), new Github(), new Authentik()])
export class Oauth {}
