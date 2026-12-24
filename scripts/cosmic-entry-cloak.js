(() => {
  'use strict';
  if (window.__COSMIC_ENTRY_CLOAK__) return;
  window.__COSMIC_ENTRY_CLOAK__ = true;

  // Standard ICO data for blank/blob tabs, which cannot reliably fetch a favicon
  // from the opener’s origin. Images are the bundled imgs/tab-icons presets.
  window.CosmicShellIcons = Object.freeze({
    default:'data:image/x-icon;base64,AAABAAIAEBAAAAAAIAAGAwAAJgAAACAgAAAAACAAPwEAACwDAACJUE5HDQoaCgAAAA1JSERSAAAAEAAAABAIBgAAAB/z/2EAAALNSURBVHicbZNNaFxlFIafc7/7M52ZzM3MZPKjE41tFAr+oYuC6EIkQrSIoBZb0oVFUBHrTpSqK8lSMUpVtLQUDYiLgqDWENRCtBR/qi6qLSiKCDUupqTjOJm5974u7kRq67c7H+c8fOd9v9eCUk383/Ec5nmDQihNQcIzB0CmFAD/kkGzvOF8i4zk32sXDeGiIuvdFgBhGCMlFwHMUH8dJT3i7XOUt91G1hVKerTeXqDz+4/cvHUOUvH1T+8QFRsXAMxAGS4epvnCYSxydM+cwvxNuCBk/M0PmVxcZo89hF/3efGDlJO/HhkAPEO9Hq4cs+Xd71h9ZR+tIwdI1c/ZgHfFVUw/8h7+qk/aWsOcAwRBqaagVJfzC9ryxjGN3PuoAIXxuCYen1dz38savv0BeSDKgWYXftCt9y0IUBRPiKDSkOdC1bfv0fShE3JBQWFtQptfX9JNv0nXfy/dcFqq3rlLHqg0u1OTh44pLNcUlGryzDyU9ihuu4Pu6ZOk/S71nU8yfPcMP+++n1O31GivrNCcP4wfj5F8/imV5rW4Sh31e2wYjdY7WFjILYvrJC3RPr5M0m7R+XIFV3GYGUQRWbqOshTMNgCG+n0ww8yjffxjvDBlav/7jD82z+jep1lb/oS018GLCijNQFkub1Cuy48qKjSv0dajZxU1rpSBqjNzuu6rv3XjGWnza0sKKg0Baj53UM1nD8jMU1gZVe7C0Egu5D0P6+rFb+UXYxkojMcUVkflByUBauzYq+mDJxTEDQWlqoJyXfkKWYaLSpz7aJHON58xtf8o1dld4DzM34Q/djmTz79FfNeD/PHqM2R/rWHOBwm7MEzmHP21Pxme2UF99xMEl01B4iBLaH+xxNmXniLrnMcNVVEy0OziNFoQkpxbxYvK+CMNSIWyjN7qL/jFKub7KE0G/5NLARsvUZoOnMlz4oWF3Dr9t/0fSKE0SI+r9Y0AAAAASUVORK5CYIKJUE5HDQoaCgAAAA1JSERSAAAAIAAAACAIBgAAAHN6evQAAAEGSURBVHic7Za7DcIwEIYTBBUdXoItPAg9omQUyoieQdjCSzADFMgonO+NrRCEpRSxL/d/ufP53K/Wm3s34VhMKf4H+AqApeej7fVGrqUYirlh97Q/XMq13lIFnDAFksXzgBBqgLE49peY3fGM24whxBRohaGNNlrqTagRh/anfTkPU8AC5L+wilMQpk0oiWMhlmyxddc5QOXXUiUsAEcsiXCRwdZMEYAOUgyvxwLpBoDi3HtzgFpjvgAwz54K6DpjN0wxvAlRopb9gEaAKxvJOVe61Q4iCsJTCWw7/rQXaHywEbC2Vqu4CIA5q23f9EakSV3zO2FVAA2IdcO6AGqO+faCnwF4AEY/fedzTA10AAAAAElFTkSuQmCC',
    blooket:'data:image/x-icon;base64,AAABAAEAICAAAAEAIACrAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAJlSURBVFhH7ZdPaBNBFMa/l6RNk6AmtlZaERWFQKFgCkIPIniQUA9ST/WoKAqe7Mmr3hQP9az1KCiKIgiteChNC9WD2dRaiYqaKHRNk9rY0pDmz74yq6n1HzvZTLQH57S78973fvvNG3aHsHaMaH6vk/rB3E2EvQBaf5i3fzPLjBiInuTKPICDoWxFiioX3vFoDwwMEqjdfh3rTAbPwIFTuf1dQyLaBPBFYmGAh63T1UWwgw8LCMLY84CXS9MEalMnb60knMi53J3kiWjnHMCAdYr6CAPoJ18kegugPvXyMop8m7yRaIJAO2TCVccwOEm+iMaqhavR+w8g7cCupkZM7ev4xd0lw8BsoYREfhlDcwu4rmdQZPlVrRngZ6I76XmciCel28A2wJWPKTxbzGG3x42z7Vuwzd1gFi0DaBmflHbBNsDxeAJ301+/KX2tAdwIft/J3dE4XizlpVyoGUB8TK7u2Y6Tbc1mQdETwafTyJaEF9bDNsDvpNPFEk6/SuLx/KJ15W8RSgHEW19I6BjUM/UHqDRhc4MLvS1+HApsMIuKDXhk6i1GsnIu2HZgbROKwhNdQXT6PCbEzdRnnHn9QcqFugA8nPuCYy/f1xegsgSbXE5zCXo2b1wtKOYuJvT6AvxJ/V2+gPDkG+iF4t8BMABkiiXoy0Xcz2RxbSaNhbJ4Kjeke0BOrvqodQAwqn0CYWv17AoyGCnxTzhMoLACuaolGPyIPKPRSw6i81VnK0gwmC9T04S201mABoJfgaa8BCNbbkTIPJp5xmJHHcz35LNrj2SgN3cg9GB9HE5X3+cfHM9XALfENj09izabAAAAAElFTkSuQmCC',
    brainly:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAC1AgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAJvSURBVFhH1ZdPaBNBFMa/F2z6R7JJS7OhrcYiiElAsQdBUKigUhQFPah499CjudSD9NSD9VTwquhVD4oGrBWhIiIRLSrRRhTbprUtSdPGkEizSdd9sisJ9U/pJE6M7mmXee/7fvPmzQ5DWP24Ol2KvSkI8B4Q7SJA/WG8wg8GFsD8GqBnmcLyENKxdFGKii+KO3AYxFeJqL1CH6E0Zp4H09lMMnrfTLAAFNXXQ2QbEVKQFMQGjpgQ5HR6m7l+4zgRtUnSFpKxKqHRDlI8/nMEGhLKkhzE4KAJcINApyVrC8kx+CY5Pf4YQFuEMqQH8TQ5PQGWrluG4P8DYHc3Ynfo2C9z05d1rCxp0OayWHo8j0RoEjDEiypcgbUAfiZKDMfwceC58CJUDDB95S2y4yk0eh3oOLMdDW1NlqmhGwh33xKuQsUA7/qeIvVkzjJt6e6Af3BvadZjJ4eRn/0iVIU/BjBXe2uwC+2ntlmGZk+8OBqCkdOrC/A79UJKw/v+MDIvk0Lm1mEk+h8QaUI9k8fU5QgW7k1VH6DYhHUuO9wHvWjZ9/0UZ2a86X2EbGRRCKLiCqxuQtNp5/VDcPiaLdN4aBITF8dqB5Ac/YQPF8LVBSguwQZHHVoPbEbr/k0lQ3Ns9lq0ugBrqedmsoj0jkL/nP87AGwwVtIa8vEcFh/OIH5nAob2Vci8rG0orFhmoPAuKFNXOLz2AIoaiBPBI4wsMZAZCVLUwAgReiTqCksx4wE5Vf8giM4LZ8kMZL5EDS5fZ73d9goEl0ztdbUY6XzB6LKuZg7Vf8JGdHvdJIkBBnA8m4je/Tcup6WJ1eB6/g0VYRxrRAV/3wAAAABJRU5ErkJggg==',
    canvas:'data:image/x-icon;base64,AAABAAEAICAAAAEAIACLAQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAFFSURBVFhHzZfNDcIwDIXpBHCDC52AIRidIZigXOAGE4BSyZVJn53nCNJyq3DyvvgvTrdZ+NdF9If7883Y94cdvS9lqIWP+63LcHu8pv8ZEBdAhEuiFpHAeCAmACM+nE+jdn+5ml4pQUCAJF46tYiLsgeRbBII8sQMgBFPG0YBLIgvAOR2LaRP6QFYa1A4ZgDa9bmIjrcF4K1BXpgAkOtLm6HMY9bofKgCyLNff1cBeCWH4ukB5AmKqkPnwugBNvOZNszaSBhoAKbp6NOzfQECoAyvAfBK1fQAk0Ssm7291gtgtdlmIbDcWwPghSpcBWzcWbsZQFqIruAmjchqRlYW/7wVRwE8NzNlDC8jBNH0OhaAPBeaDiSRi+kvI5nElrkdowD0UKohrNKcbP41lkcgSt1unCOdp9q6n2b56RZ7nLL9vcbuAy0jbjBzZAEhAAAAAElFTkSuQmCC',
    classroom:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAAmAQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAADgSURBVFhHY2QYYMA4wPYz4HTAly0M/6npOB4f7HZhOIDaFqN7At0hKA6gteUwxyA7AqsDpF9GUDP04WY9FV8BZmN1ALLvae0AZEfAQ2DUAeSEwIek5fD4FZgXSTDdwNIAVaIA2XKYzYQcQTUHYLOcGEeMOoBqIQAK7gFNA7D4Hpm5AF8OIJQTKE4DxFiOzxEUOYAUy3E5YtQBFIUAwZqGCAWjDqBLCODKLaCqGq8DQFEIa5RQ0iYkxgEEW8VEpCeKlOB0AHIoUGQDHs14OybI+qjdSSG6a0Yrn+Myd8B7xwBWeMMhzB8hmgAAAABJRU5ErkJggg==',
    clever:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADkAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAKeSURBVFhH1ZdPSBRhGMafd3bW3WnWmsV/GWVLblRgUERgB4kwECUoT22KYrthhy5ZQQZSHS0DI6hDRNqpOih5yqBLUFAEGYWHQkELLHfT3VwWs52dN3ZsNyuR0Z2drTl9MO/3PL/ve795ho+w4PG0hBXRpraBuRLADiIqXvh+pWNmDgJ4DaLnakLsHut1R1JalBqU+4O1AugWCOtWamRoHmNCAx8bvV38MFmvA3iPTtWQoA0aEjCpSGOuS0JQWUPE7ZDiwwBKTdI2JsOYmKW87eT1h04SodvYLHOrmNFG3kDoHgGHzZU2psbA/STAGAEbjU0xt4qBcdocCLG5sstT+z8BClYTWmtXYct6EWVFNpQoAsIxDZNhDcPjKu48nsXop4ShrVj2Dvj2OtFWL8PtSmfYX0avRlT4OtNhtyTIsgCa90vo8Mm/CcbmGB+CGvIlQrEiIE8EsgJQXmrDg/NuOOzz/lMzjCv9MfQ9/ZYGstuApmoJFR4Rp25GzW1BxxEZzdWSLsoMtF6bwZO33w2ZLFVkuAV32xXs8oq61seQhupz0xmb6z8jozkwdL0AsmP+4L14F0dT11drAd7cKIQzb97z5fs4Gi9bDDBwwY1tG2w6wGREQ9UZi1tw9Xg+6nY70tve3hNF/7O5jNtg+AxUbrWj9/QaCD/zZzrK6Oqz8DNMLvViowsN+5yLBlFcZWxaa4NLouwEUdJVdpIOcXDPr1Ys1oOsJOFCo6oKO04ckFGkCFBkgstJ0BgYmUhgaDSe3Z9RxqfuDwHDh9Bs45QeeQPBzwQqyZbBUroMniSvPzhIRDU5AWB+lAToJKKzOQK4RJ6WsEcU1CEiKFZCMCOiauJOPdfK/V/qBeJ+SwE0OjTSUzjwb1xOUyvPxfX8B7d4HwvhkEZ6AAAAAElFTkSuQmCC',
    desmos:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADBAwAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAN7SURBVFhHzZdrSFNhGMf/z9nyuC11y+ssKDL6UBnVlzSiIrtKRVlQZBSZEkSBblSWKPZBu5pRVFCBChEKYRSRdiEqIwzCIg0yIgpibtNyOrUpet44Z87UnV0cU3s/Hc6e5//8znPbOYRhR5vdrlUrHDmMURIIiwiIGf57oNcMsILhAxGr7xkILbVd0tlcWuS6iDNaN3IQbgGIDzSQn34mAVymuSSmRrSXAPRGy3oCq/VTIChmArhUEYIicm06TZ/jEwj6oCj7L2LqElSJpDeYs4lQ6r9f8CwZQw7FG8yVIOwMnuwYlBiqSG9s+U6gmWNwC5opA/tB8UYzC5qiByF9BIdWu4B+wd1g3AFCpwANBTGwdA5gTckvDIyCGHeAtfN4lGdoITAgIdeCvoGRWRh3gOK0cOxbpkLdlz7sutHuVoMxAejUhKSEEMzQKSTBz+Z+n+3zNi8aM3QcCh/YcfNVT+AAWSvUKNgcBm5oeQNlr3uQf98O5qGN58cr8cQQKQVdea4NX62j8i+uYn+m4ETqVBxerZGE2rud0XQaJ0n5mx7kVdtlM5G3aSoOrdKg2dyP1Rd+ydr4BEhN5HFzn1ZyvtfggKGqA0oFoXBLGNKTVNL9A+U21Db1ugV4lx8NcQRPPbDjhkz6RQevANM0hPqT0dDwhMdNvcgoH/oXBRFQeVCH5XNCpBkXU9zx518tXOBieRYWWvF7MHOjKb0CnN0Rjj1JKpg6BKScb0OnY2SxxaZ8fjQKMWEcahp7kVnhBFRwwDNjJObGKnG7/g+O3+302KweAYY30JE7HahucMiKrJvPo2y/s0QXn3bj8rMuXN+jxcZEHo5+ILmoFVa7zAocVPMIUJahxbp5vDRqKR4ayEV0ZXcE0paEugGKTy5mwNuRBZgdpUBdbpTkl1Vhw6NG9wYbLiqu26vpWmxYwA/d9pV6l6EswOnt4dibrILJJmBpUau0Rv05C6YrkZwQgrff+vDxp+8lJTsFvBJoLorFFAVQ9LAL1150+xM7YBu3DKhDCC+PRUHNE5YVt44YrYCjeHGULUGoEghXcV67N1gwPjdhsAJ50hFfSs1EiB3vQHL6jMEivhPWEmj9pACAPaY4g/kMRzg+GQACw1mKy26ZxXH0HgTnPp2ow2ATBLbY+WmWY9lGHKueqNhSHAFbTaVx9/+Pj1PXk0/G5/lfZQVhO0yhmuIAAAAASUVORK5CYII=',
    docs:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAC1AQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAFvSURBVFhH7Ze/SsNQGMXPoRWEONRF0aW+gFA3B4cmS9FJJwdXH8Di4KBDh4TqIH0BV0EXwcm6qKObXdztUtSpQ2oF236SQqA4eG+b2z+BZrqQc05+37mXwCV6nmxBUkz6eYDrBDIgFnrfD7wWfApQAeRZWnOlpwLrYRbDheM1NgG5ALA88If0jDWA+w/H1l0g7wLYnp8jUNbzm1JxK4DgRlHmZzqNVwJLpqI1c2rNH2uVjusfgChpmszKBHnarn9FYtdssl6aCK6DBt5ApPUshlWCKh3PF8OxfcVNAbQaON+bRSad6KvaSrWNw8tvpSceAMoxIgi0GoiQr7TGA2B6CJUbGUEQjzMQYUClVasBnUOo++f7SxQPAGWPEQRaDUTIV1onAuAdwKISdTiCD9qeXyaQG07+/6kC3AdbcArgaBwAAM6YLTZX2G69kEyNEkJE6pJIrnWvZo77tQN2bkYLwO3HE+t2Mi6n4eTjuJ7/ApgBt1p9xqGAAAAAAElFTkSuQmCC',
    drive:'data:image/x-icon;base64,AAABAAEAICAAAAEAIABbAQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAEVSURBVFhH1ZcxDsIwDEUTCbGwcAMO01OwcgwOwDFYmThCb9SBhQUhBRnJVRLiNDZO02Zt1Pfy7aqONY2XzfGdc07Dz1pLcn4eaEEp8VgmEKgNRylfYhSYCx5LrFvg3W/HUm+6F6tfsQzfBCTx+3AkSyREAvvr0QyHe/LEHAlIYX0CcHpc/6YgSqCpgA/XSIGVQAoOElQZ4NlUQ6oIPE43k/okVQWo0wMcl0SiOIGmAiVwaQpFCTQV4MAlKWQToOAA8psv/iFQzZj6KrIC3eXJ+r2WbO7Pu2AbKVADjmRfYrkCYFsjBbIEqamotkAwkknHspLGm7ofLGcqnjOF5MUEo5JMyJxSZK9m8Yu0ZFiXU85pNPZ+AB+yzyE1RcdFAAAAAElFTkSuQmCC',
    edpuzzle:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADBAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAJ7SURBVFhH7ZdNSFRRFMf/5823Ss7ANFFoDTlRLcRc1UbDRQy56ANCIYhsJggCJSGQNmVQULRwpSVEBRHoJphapNCmVVGUIQ2EGo1g0ryxmdfYp/PmnbgzTAgV3pEbFvhW9737P7/zv+ee++ASFj3BjozXbjO7wbwLwA4iCiyeX+6YmXUAL0H0xMzb+xK3fEaJRaVBXUTfq4Gug7BhuYmk4hizFvj4mxuBB0JfMBA69iFMmjUiBVAksphbhQnaeNjwuTy5OID1ithyGMbsV3LWUyiSOkWEPrkotSpmdFMomhoioF0tWo7GwLAwkCBgk1yIWhUD07QlmmK12PJoqwZWK/D/VaDCBXTtr8TueifWVmtwOwm6YeHZRA7n78zjy/e/eApEwuEzXtT4td9mmZzN48gVA+l5+ZNd1hYMdq5BS4OzkPz5lIn++58xM2chGvagvdld+D76YgGdA1npMpRlID7oh8NWZO/rzeD1TP5novg1Pxz24mvT6TSShiVlQtrA9lobYud8UtCT/Vk8HFuQ0kob2FZjw71eOQNnb3/C0KNvag0QAeMDfrgcRe6hiwbG35q/JAlUa9A/ypVfBEtXQIgvHK1CW1Ox2cT+d13NIpHMw6YBO7c60NbsRsNmB1p60lKrL9tAlYcKfVD7h2MogKL5RBPKPmVVQEDFFpxorcCeRhcCXg3eSkLeAibfmXg1beLpRA6xx/J/o7INyK5MVrfyBkJR/T2B1sk6VqljcJJCEX2EiMIqwbIsZh4VBi4RUY9skEodM1+mYEcmaNfMMSJ4VcKXYjHDMC17Y+FqVheZO6gR310qSOU8W3Rg6qY/9m9cTksrW4nr+Q99EgELpU5LBwAAAABJRU5ErkJggg==',
    gimkit:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAA5AwAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAALzSURBVFhH7ZdbSBRRGMf/Z1aSbrre9jLuLTRDw1IQVoJMKfAyClaihhBZEhSyaT1ID6JIRPYiXZ4iqF5KewiiiwZFQgTbQ2wXLJJMQzFNsXG9rLu6e2Jm2UFJ3FmZ3XroPM3u+b7///d9c/iGQ7BsqdX56phNmxspaC4BskCIZvn+up8p/UmBdwTE7pyf6+D5Xj6gRQIPBl1xMVExNwnArttIRiIFRqnXVzcy1t0thIsARj1XSBj0yMhXLMTn9ZUIEMQUy8VhC+0DiF4xdRlCYifIUiYx6bkGMOiQkaN8iA+NxMiWdBJCqpRXD65IKe0iJrZkCISYg4eHIYLS78SUzNEwSMuW/A8QcgcYlQrWvGJYUjOQpEtGoobF0qIHTucvTE9NYuDze7x51QP3gkvWawgJIGO3FVzlCcQnatcUf/HoHp4/7lQWwJySjpPnLoJRMZLw0NdPmBwfhWfBBXWiFnEJGmhZE14+6VIWIDp6I860XBUNhDU7M4071y9gZKj/jyq3xqgRG69ZdW+1lsh6Bdm5BaisbZDy79/qgMPeK6vFwYJkAewvO4IDpdWSVqutGm63/5AJFesM21b4+LxeDHz5EMxb3JcFUF5zGta8QjHBNTeLtrM1kniWNR9VxxtXmHncbrTYKpUD2Fd4GEWHjkqCzfUVWFpcFH9HBCBtZzZqba0SwN0bl/Hx7esVFe7IzMGx+mbxP8U7IAwfW/MVaPVG0cDJT+H2tTb8GBmUIMIKILgYLGk41dQOhvHPAUopvvX3YWJsGG7XPMzbM2BJSQ9PBwJl7srZC66iFjFxCWseMH5qAu3n65Q7hMuVoqKisKegDObUdCRoWSRpksXpOOPkMTzYD4f9JfocdlDqCw+ALNUQgmTNgRD0Qg4lJpYbA8Han7eQZWUmUIwTI8v1EAL/mIvwohTPhA5cAkFThL39dhTtRKcrsmxQqRwA1BGG4D1eb7Z4NTPoSw8yDH0QSQBKafnw6NOH/8blNFD537ie/wZQ6yK8SSqSBQAAAABJRU5ErkJggg==',
    google:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADWAQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAGQSURBVFhH7Zc/agJREMYVgo1gbEJs4hlsFKxNnSqQu3gAPUdKwSPoBfQMNkmTkIBJkSYEIiPMY3Z2/j1cWAPZ0jfO95tv5r3d12zU/DRz9J9ePn4j8f1eN5w3FEiFb64vTYbn18+0HgExAXKEOVUURAVAca9iryUIorkhAljib7cjU/NqtSmtWxAlAE3cE+aqHESDKABUJY4wEYgSAO95buURJ+g8JACp+qrFAY63ogBAq7fEpUGD5PQ/WgxCoAtHAKn6n3Xr6OZ+Pii4aiVGCC+GupAAaPUoTpUBxEvsnQl0HSDAhTDAxeQ7J78bWxnAZPblimHAetpOsf8Af8uB8ftdY/uwDPcaAqXZyJoBEOVPFEIbTBMAxOhZMFzcixV7EFFxSJ7OATwNIwAQq0FYW1KqHnKZLyPNBWpNZ/fozgYXx+oLAJIL8JsH4QFQcf4iEgH4LHgQFoAkTqsvAaALORAaQERcBLAgJDc4ABdG23nlODjn+VmOdLVeTOjeygGJ3ojcFkibu7bLqXvSnBBwADPTOTApBT4+AAAAAElFTkSuQmCC',
    ixl:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADqAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAKkSURBVFhH7ZdfSFNxFMe/x6U5U1xpahnmk9uL5LB/ZiOLwrSX6RY95UNEL/WQ5Z+QoJcwg3KyLEEN6sEws1TUO3uIiqVERfYHxdTGKltpUSOzmTFP7cKGFuGd3pUP3qff5Z7z+X7v+Z1zLz/ClEt/O1GlcIXmE7CRiVMIFDP1+WzXDB4hpicM3Hcrx03NW+1OL4u8C6OQlAWiWoBWzlZIWh47wLy/Mbvf4okXDRgsmsxfb90hDSBTFE9me0zQrraEpaGKsB4CVsiElohhB9FYMhkF9WEQmSRmyRvGnE8GQV1PRHvkJUujMfNVMggaOxFWS0uRN4oZr8ho0bC8WP9oCwYWKvDXChRqz2F97HZ0vhNQ8fQoDiWfwpZ4PeyjfSjszBE7LUa5Cmc2N0OpWALzsyJYHa2o2WaFKiQaF3tPouN13YwdKdlAeLAKJl2rCL/Sb0KTrRola6uhjdah+6MVpY8OiGIBM+CBp8Vl4khKBb67XWgYrMRedSFc7jEU3NNjxDUUeAMehQKtGRtid/hKe6mvDO32y777gFbAo5IQkYSz6S2i4OgPJ/bdSpu2zwE3cCy1CqnLM3yidf3laLbV/JsKZMTn4GByKcbd39AwUIk8TREmJsdR3LUbQ18HA9sDyxbHwKRrQ9iiCN+I5aeUY1NcFmxfelDcZZxmYNj1BqMTn32VuTZ4AY8/3P1jLCWP4fF1tVgTlY7eTw9x4kGeCAoPjkSFrh2RIVGoHzDj+ssq3xj+rnT+eQnuvG2SbmDGL4hMAQv/gnlQAUHzHoRYmbbUPwxjmAwWdQeBMv3LlCeawTcpV1CXBREVy4P0jzLJfJr0Fk2igrmbiFT+pc8tmpmdbiKteDTLtSTlBCHoxtyQfmYT6xt3vmiZH4dTr/f/cTz/CfiiZ4IIlG5GAAAAAElFTkSuQmCC',
    khan:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAA/AwAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAL5SURBVFhHzZdLTNRQFIb/c8vQTnkEX+ALBAQCAxjdGYJronGhK2UlUYcoGyHBuGGpiYYF6MKFosGN4sbEuBDWKnGnEZhEGeUhAcEXgXGmZWivaXHIjBrvnUmjdtXm/uc/3z339rSXkHyVthTouq8DnPaDsBdAYcp45g8L4HgJ4s+j0XgPJvsXE1aUuFEDwYOMo4+ItmeeRxzJOZ+1CafN0M3HjtoFUKuDTQqjQXG4dwoL/JADQSg5u0HPscZA2OadvdjJqUSM7Hry17S2E6FHHOK9gnN0OAADRDjmvb3YkXPcJ39NcJKIdonl3is451OkB1p5JtaU74Pv+E43ND4wA74Uz8QGGQFQiQ61rQwsz+cmtZfjMK9PgE9H04ZIG4DV5kE9VQZSGYqydTAizJnfwE0b5q0J2GPLaUGkBUAVOdDaykGqgtu1TTi8pdxtJI8+vsPJsSHYhgXzWhh8KiYNIQ3AswhaZxWUYj8Ks/0YbWhZ62IAnE1UP3wH8ytRWDNRGN3joFW5rSUNoDRugtpc7CZ0Sj/ScCIFoG64HwsrazM3772H9fSzVBWkADgD/F3VYEXauunvliAxaM3FYFx8vQ74JxIpAFaZC6294hef5E3486DRG4Y9HhFWQQrAed99BzYLzZIF8Sef3P4guqQA1M5KKGU5Iq+UcetNBObVsDBGCkC7FAAryBaaJQvsryswukLCGCkAf+8ekI8JzZIFPG4j1v5KGCMFoHXXg+mK0CylAlELxvkRYYwUgHquAkpVrtAsWeDpHlAaN0JtLkkLwLw7DevZF2GMVAWcRuT0AWW3XBWstxEYPWGQRDeWAnCnkau4X0HRUjjJzRsTQMQSzt4RyAP8+Ohk1eWDBfLBdmigraqbhM+bsGcM2KElrI4uSbXgBB3pgeAHgIqkcD0X8XkHYBCgJs+9pQz5kPNTepmILkjpPRZxzq+QVn2mlDHrBUAFHvsL7PiibSv73J8af03wKBE9+LsA9pFoqO/h/3E4XZ/5Pziefweslib5AdFXjAAAAABJRU5ErkJggg==',
    mail:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADWAQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAGQSURBVFhH7Zc/agJREMYVgo1gbEJs4hlsFKxNnSqQu3gAPUdKwSPoBfQMNkmTkIBJkSYEIiPMY3Z2/j1cWAPZ0jfO95tv5r3d12zU/DRz9J9ePn4j8f1eN5w3FEiFb64vTYbn18+0HgExAXKEOVUURAVAca9iryUIorkhAljib7cjU/NqtSmtWxAlAE3cE+aqHESDKABUJY4wEYgSAO95buURJ+g8JACp+qrFAY63ogBAq7fEpUGD5PQ/WgxCoAtHAKn6n3Xr6OZ+Pii4aiVGCC+GupAAaPUoTpUBxEvsnQl0HSDAhTDAxeQ7J78bWxnAZPblimHAetpOsf8Af8uB8ftdY/uwDPcaAqXZyJoBEOVPFEIbTBMAxOhZMFzcixV7EFFxSJ7OATwNIwAQq0FYW1KqHnKZLyPNBWpNZ/fozgYXx+oLAJIL8JsH4QFQcf4iEgH4LHgQFoAkTqsvAaALORAaQERcBLAgJDc4ABdG23nlODjn+VmOdLVeTOjeygGJ3ojcFkibu7bLqXvSnBBwADPTOTApBT4+AAAAAElFTkSuQmCC',
    quizlet:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAAdAwAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAALXSURBVFhH1ZdbSFVBFIa/kZTsIiZRGIZCUSEZ1kNEGOhJMi3ilIoFvljS1UqRCCyDosiSshsWkVgUqKGVFF4qTITCHiohC4mIJDlkEkhphooT4253TgfxjDJRrae9Z/75/581a6+ZLfCIWKcMFv7kIFkmIBrBDM/5cT9LPkloQdAsByhqvCO6bS5hPzhSZCKCK8CscQvpLXQhyWyoFLUKPmwgLlkmCD/q9NYbQkmSlAkRs0ZO8w/klRCEGqLWpXH1QZRwpMhsBEW6q4ziJDkiLlWWC0gzSqxJJqFCZeA9gnDNNWZhknbhSJXSLOvY2P4/A5HzYG08RMyGsFDoH4APLnjXDjfvQmfXH8rA5EmwZwusjAHxq339Ltbfb5kordA3ob0FudshyeEm7nDByzYInAiLIiEk2D1XdBnuPdQzoWVgaTQcz3MTPmiCk8UwNGSNBU2BggMwf471/qUHtu6Drs++TWgZyM+G2OUWWe83SM+yRDwjeiGcOuQeKb4KVTWGDJw/Cqr4VLS9hV0e2bAlVF3cLwM/P2tEiSsTvkIrA9fOQNjPM/Lpc8grGJm24hJMD7HmGh7DsbO+5EHLQGE+LInynYGa6xAQYOFu18KFUkMG9mbCulXuGti006qF0WrgXAlU1xsysGAuqDqw97e+EQovgt3Evb+Cvu+wcQf09BoyoGh2bwbnajdhewe8fjNyH1CN6EaVb3GF0KoBBVSdMCsD4le4M+EtofpCeTWUlOmJj8mATam2Q50F4WHWl6HSb8fh09DUrC8+LgPe9IkOyN1mnQ+qPWcdhK9eTWo0S9pbMBpJRhqkJ1uI1jbIPQKDg3qZMGJASaVvgKCpluiTZ9DSqm/gIzBTD24c1akupXUCEoxTaxBKqFeX0gIE+zXw5iGSEyLWKSPEBF4IgceVwryWN6OUdMtBFg9frhypcj1w68/LuhWkxPmoUlT/Gz+ntq+/8Xv+AxCKBpeKDor4AAAAAElFTkSuQmCC',
    schoology:'data:image/x-icon;base64,AAABAAEAICAAAAEAIAClBQAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAVfSURBVFhHzVd7UFRVGP+duyusuCwsiOjCgqiAKJSroqDmg3FUqFHwmY02VjiVVpOOBllNlGuijtpkYy97Z74GS2FEzHQMZUG09QUk8n4pyGOBBVnc3dOcSxiXXXYXh5k6/917vu93f993vvP7vkvQcyVp3TmxYQOl5ggAEwghwwT7j/lAKa0DcI0QLttsdN6LJJWuG4o8wtymiSZmeoAQonjM7zjkRimtoRyJxzuR6cyhi8C2rPkcJacdQhggIzNBDCNBsD1TTkyiPAIyYoCwHYLhM2FCGIE6600OZK9DXj2MvFzE8JU582+qWgy4327sLwTMoBsIp9YcBrDCnvcgjiBeNQxPB8ox3dcVMmeRwKXZYMKlylacKmrCAW0dHpqpPUi2f4QQdVYZAfG3Zb0oSI5PFwRA4erEmxnNFDfr2nG5Rs8/T/VxRajXYIi5rpKqae3EuvRSpN5pskmCgpazDNikmjBNgY/m+PFAmRWt2HK+Ark1eosIWYam+kh52+lKV94+8VwFdmlqbJKwSWBzpALJUX7Qd5qx+WwZvtSy62x/vTrJG8lR/pA6cXjr93Lszr7bp1OfBJ4JlOPE8mA0dRih+uoGKls67X+5h4WfmxO08U/CTSJCzKECnClptupvlQBL5531KihlTog7dhsnC22fZV/MVozzxM9xgSjRGRC8XwtrdWmVwMsTvbE/OgCH8uqx6tciAb6vzAmJ03wwy1+G0XIJmjuMKG4yQFvbhtTCRotIjywOwtIQD6xNK8E31y2P0CqBS2tCEeEjxaQDN3Cttl1AIGtNKF9s1taHmVX44I8qwdbkEUOQ82IYX8Czf8yzcLMg4DFYjLqNk6HvNEG+Kxc9rwiLuHDdBB7kiz9rsS/3HgrqH0BEgEXBHhARgmMFDYKPsIupT5gCZzEH7z1X0PBAKFgWBOaNckP6yhA+ldGHCgRgwZ4S5L/SRYDVxcbfylCqM9gtzoznQjA3wA1zf8rH+fIWIcHeOvDseE8cjA3E+xcqob5YbQGesjQIscEegvdMlFjkLCMtBpOFz3tP+SJppi+WpxQi5a9G2wSWjPXA0SVBvODsyLIuIguD5Fgd5oU5I2WQS8SPAC9WtmLWD5bn3C1my1IKcdwegRlKV1x4fjyO5jdg5S937KaXqV7STCWiRsp4W689V9DY65wPLw7EshBPzPj+FjRVXfLdvSxqwM1ZhIZN4Shq7MDYz65Z1MC+BQE4mteAU8U6XvNZV0xZGszLr4kCQ3fnWhwDK9xRcglkOy+j/aHZNgG2q3khFFMUUkh3XMYD478OPYvQWmpOFDZh8bHbgi2JmENbwhQ+cpaB3suqDqxVDcPnMaOwNbMKST3u9ZBBHF4LH44ZShnCFVI+etaG2U04U6LjG0/v9KtnK/H2dB/EpxXj2+v3HSPA7nXR+olQujlh3sF8nCsTXh27hfGPwWx/Gc6uGscT7JcUM/+YMe5IXTEWtW0PEf71TVS39q8ZMcm++tIT8HQR978ZdUeYOE2BbXP8oOsw4Y2MUhy8Ve9Q8KvDhuLjeQFwl4iw6Ww59uY8Rjvu/hKbCbZH+fHjc3qxDmtOFqG+j/lvqIsY3y0cg+jR7ryEbzlXgZ32BhKi1twjgLet0NhI9sn8ALC0snHs6t02aKpbkV2lh7OYYNIIKSJ9pFANH8KPZRXNnXg9oxRpdkcy1LKZ8DQBmW8vt2xGYG16wRj3ARtKKWgG4bZqkkGQYI+AQL0AjPdyQaSvlB8ycqr1uHVf2LYdwqPYQbBdM5IYqZYQ4u6Q0wAZUUp1VExUXXO0OiuOAzk+QNgOwZhBYvFuxIn/yc9pN+f/4Pf8b2RhRULKHLD7AAAAAElFTkSuQmCC',
    sheets:'data:image/x-icon;base64,AAABAAEAICAAAAEAIACgAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAJaSURBVFhH7ZfbaxNBFMa/k4pVorvx0hbjJUUqpWDRSJUGoaBIixckUjWrLxKtD30ziLR/QopCHvtgLvggGrTeUKwXFIrYosUoVbRYpPESbKOSVEOtmBzZQIqBrmxmAynYedkd9ny/+ebMYWeG8HcLOS1SutwDQiNAGwmozPsu2GFgHODnYAxMlE354L6WyKEo9yIFXDsB8hNgFRxHl4yBGMBtE8fCt1VB1oAUPNhCbOrVRShSEIN3qSZIPn94CU9mXhFhRZHYujDZTHC6nqSA6wSBfLpURQ5isIckv3KRCK4is3XhmBEm2a+MgmDTpSh2ECNKckBhLa5lvhl7q7fAal4mNHQs9RU3Rp8g8Sulqdc0ULlQxiNnF9SnkTY+mcTWqx2I/0zOiNE00FbXjDMON94mY+h5158nXr/Uhj22BtyMDuLlt6imv9a1DqyTrTj5OIjAm3uFGei070envRXeSA+8kct54kM1Tehuakd7XzcujPRpGvgXY/pPqFUDs8aAmuZb0ad5s2ysqsWR2u04N/wAA2PDmhnYbducXaqZsqg7A0YKMKc1ZKDkGZgrwpIvwVwR/r9FeLyuGacdbgzGR3D/4wuhzWjHqg1oqKjBqf4Qzr6+W9hmtGZRBZ4d8GEelRmqw9+cxqZLHrz/ES/MgBq92rwc21bWGzqQPPw0hA+pL9oHEsmvfCZClaFpCoqZMaaeinsJ1CLIMCRj8B2Sg4oXjA5DJFExoYsWhJTq8gxHALKIcsR0nJgykT17NVscUPaZgCtiIDFVhtj5/Wj4+uy4nE7PoQTX8z8NMI/GAlSWAgAAAABJRU5ErkJggg==',
    slides:'data:image/x-icon;base64,AAABAAEAICAAAAEAIABJAgAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAAIDSURBVFhH7Ze9UlNBFMd/h5sP8VKAEEEabCmckcbBikJBDI1Uau8DQKOvAM44vIAPEBodh8iHUjg2OjaxYWylySQkoxT3wiTmss4mEyYqmWwuC9eCrXZmz/nvb8+e3bMrtDT1mn4vzqIoJoGbCFdbx0P3FXvAVyV87vvFisyz39SSZsdf574KeIkwGnoiE0dFXhyeuGk2tHkdwMtyD9g08bdlIz2kNYSoLAM+7ADXbIkb6Sjybpwb4mVZAFaMnOwbLYq3RgbhoX1tA0XFqo7Ad2DMwPwsTHY1gDoLZVPNtgCSHCEx/hxnaAZJDpvq/WGnKkWC8juq356iKoUTNdoCJCcyxEbtpEYtv0ol96g7AHemDPFBDj9NcfTjY6gI9FyZovf2B6iW8d+nugSYa6SG//b4sgwF4XbQabsFfzs6qTTOwC0jiODnF4LSet3WGsDluwXjZNTJd7A9YheguRKjELRsnbUIXABEH4FZDxzXLAUCH3+zz24SRn4MzZb+r1X4UzBdgsTQqa5iZ/AOlya3w13FdotRhkrucXe1oFGOX+CkppHEyYWk07bUy3Fpq1GOq8XuADqJ2xrXb8ICQrgXx2kpFEVdDfV/QP8LomhbGmAJeBbF7MCyHG5wvVYjJ0L/eUIoxX4sxkT9uXOwxvyR8Oo8AUR44M7x5v/4nDZXHsX3/Dfwlh2TUS/bhAAAAABJRU5ErkJggg==',
    wikipedia:'data:image/x-icon;base64,AAABAAEAICAAAAEAIADwBAAAFgAAAIlQTkcNChoKAAAADUlIRFIAAAAgAAAAIAgGAAAAc3p69AAAAAFzUkdCAK7OHOkAAASqSURBVFhH7Vd/TJR1GP+88L733ukdcHAcBAEbEv1Qw4iKVQqk1mI0BJNKFISWDCQWlJYl/Zg6V45p0qxWY0yawVAYikxTLKVlDSsHM0RN5AC9A07u4OC9937wtvfL7gbiAbLD1tb3n3u+z/eez/N5frzv+30ojFuCIPho9cYS3mJ/lrfYwkZHBXb8+WxlDw+KZyV0p5RhmgJUincoijI4sCiHYBjhV+v6jBWDJk4m6iQMDQntOVufE+wsNhssVjvR+ShkI4Eq7/WKeWyNuCcEBkb4FE13f43FaoPaVwFf7/lg3OTcwcRqtUNvHEbfwBAkEhphwaqXfeaxhylBEJRXuvp6Boc4WUSYGlIJ45aoXYFwvBV/a3rhrZCNRIT4h1DGYX7b5eva7YEqL/grFXPq3AHee2sIOv0gIkLVH1JdOsM5bb8xdmFEEDwoZ0vMKZFRQcDFqzcQqFL8Sl3R9A5xvE0eGaaeU6e3g7d36iBjGRPVdk0rCBAQfr//PSXQ0d1P/P1PwGUGNhVsxaHaY5PKUne4HLFPRhN98+8XkLQqg8gfF7+N3I2ZRDYNj2DBQ7FO25joKByrq5iANaMSNJ7+GWsz84ghTdNoOd8IPz+lE2jHrr0o3V9G9k/HxqC2ekx2rHVZ+UhdlYjU5MRJgTgJ/HVNK8BFE1osViyOToDBOEgA9uz+BGtfTXGCxS5LQkeHZqyZKAoXmk8hMGCsmYdMw1gSsxwXzjdCIZ8/OwKiVUHhNlQdOkIAnl8Zh4qyUiK3XryEV9JzIJfL0dnZRXS7dxUjY90aIlfX1ONo/Q84ULZvknNRMaMMiH+sbziF13OKnGW41NpEIvqsZD9uanVQyOX4+tux+ibEP4PKii+JLNosT1g6IWPjmcyYAMeZseixeNJY4irduxNpq19C3IpUbN3yJry8FEhZk+0k2NZyFgxN4+GoZfjzt5NQKr1nkAFKQHiw6xfRxrzNqDt6ggAlJa7AlqJNSExOR1tLExiGxuLo59DXryfn+/bsgIyVouJgNaq//+aOzieXYBoCNXUNyM1/j4BJpSzycjag47oGX33xKdG9+8FOlB+ochJkJSxiHn8U2Rtecw8BsaMXLokDz1sIIMtK8HnJdqQkv0j2Z86eQ1p6DpFlMikkDIMzjbW4L9D192ViD0yTARE4I7sAJ07+5MxC6x8/wkshJ3u73Y5HouKcj+tTT0TjSE25y+jvugSiwcHKWhRu/oiAvrAyftLjVVBUjKrqOnJe/H4h8nOz7oYAEB6smtJgYMBIOlsQhEkvJNGw4fhpZL3xFsFo/uU4QkOC3EtgSrRZHN7WA9NnYBY+/iMZuNyp48wWmzQyLMDdQU6JR65kDG2mOnr07f0GU+SiiGDcozspHJdSf6W8neruNVbd7DOk/RvX8iC1dyVlNAsR3T26No7n6QdC1GDZuR1MzBYrrmp6IWMltgXhgQ+OjWYmLlNzQ19us48iOEAJHzkZD92+DCYOPboBeHp6IDTIb72vXPbdhOG0t89YYTRxMk8PirzPxV93LDEwq80G+6hAhlN/lXeGOBeK2BM8kPH81lCJmbMstdjsoe4bz8GzEuaO4/k/Lu80WpJtul0AAAAASUVORK5CYII=',
  });

  // Keep Chrome's existing about:blank document. Calling document.open/write
  // replaces it with a document whose icon updates can be ignored by Chrome.
  // The source is our generated shell HTML; replay its inline scripts only
  // after the frame and head are attached to the popup's live document.
  function mountBlankCloakShell(popup, html) {
    const doc = popup.document;
    const shell = new DOMParser().parseFromString(html, 'text/html');
    const scripts = Array.from(shell.querySelectorAll('script'));
    for (const node of scripts) node.remove();
    doc.head.replaceChildren(...Array.from(shell.head.childNodes, node => doc.importNode(node, true)));
    doc.body.replaceChildren(...Array.from(shell.body.childNodes, node => doc.importNode(node, true)));
    doc.body.removeAttribute?.('style');
    for (const source of scripts) {
      const script = doc.createElement('script');
      script.textContent = source.textContent;
      doc.body.appendChild(script);
    }
  }
  window.CosmicMountBlankCloakShell = mountBlankCloakShell;

  const PREF_KEY = 'cosmicAutoCloakV3';
  const OWNER_PREF_KEY = 'cosmicOwnerAutoCloakV1';
  const CLOAK_SESSION_KEY = 'cosmicCloakSessionV1';
  const PENDING_DESTINATION_KEY = 'cosmicPendingProtectedDestinationV1';
  const params = new URLSearchParams(location.search);
  const nested = window.top !== window.self;
  const isCloakShell = nested && params.get('cosmicCloakShell') === '1';

  function canTurnOff() {
    return window.CosmicAccount?.verifiedUsername?.().normalize('NFC').trim().toLowerCase() === 'thedevilangel';
  }
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; }
  }
  function getPreference() {
    const ownerPreference = canTurnOff() ? read(OWNER_PREF_KEY) : null;
    const saved = ownerPreference || read(PREF_KEY);
    return {enabled: ownerPreference?.enabled !== false, type: saved?.enabled === true && saved.type === 'blob' ? 'blob' : 'blank'};
  }
  function setPreference(type) {
    const owner = canTurnOff();
    if (!['blank', 'blob'].includes(type) && !(type === 'off' && owner)) return;
    try { localStorage.setItem(owner ? OWNER_PREF_KEY : PREF_KEY, JSON.stringify({enabled:type !== 'off', type:type === 'blob' ? 'blob' : 'blank'})); } catch (_) {}
  }
  let reservedPopup = null;
  function releaseReservation() {
    const popup=reservedPopup;
    reservedPopup=null;
    try { popup?.close(); } catch (_) {}
  }
  function reserveForLogin(event) {
    if (!event?.isTrusted || window.top !== window.self || navigator.onLine === false ||
        navigator.userActivation?.isActive === false || window.__COSMIC_ENTRY_CLOAK_HANDLED__) return;
    try {
      if (sessionStorage.getItem('cosmicGamesUnlocked') !== '1') return;
      releaseReservation();
      reservedPopup=window.open('about:blank','_blank');
      // This tab holds no Cosmic content or credentials until both gates pass.
      if(reservedPopup?.document?.body) {
        const body=reservedPopup.document.body;
        body.style.cssText='margin:0;min-height:100vh;display:grid;place-items:center;background:#02070b;color:#d7e8ef;font:500 14px system-ui,sans-serif';
        body.textContent='Finishing sign-in…';
      }
    } catch (_) { releaseReservation(); }
  }
  window.CosmicAutoCloak = Object.freeze({getPreference,setPreference,canTurnOff,start,startSignedHome,reserveForLogin,releaseReservation});

  if (isCloakShell) {
    try { sessionStorage.setItem(CLOAK_SESSION_KEY, '1'); } catch (_) {}
    document.getElementById('pass-field')?.focus();
  }
  if (nested) return;
  // A query string or a flag left by an old tab doesn't make it a shell.
  try { sessionStorage.removeItem(CLOAK_SESSION_KEY); } catch (_) {}

  // The initial ICO is a fallback while the child loads. Publish the embedded PNG
  // on its trusted reply so the browser sees a distinct favicon candidate.
  function shellHtml(entryUrl, direct = false, verifyInPopup = false) {
    const target = JSON.stringify(entryUrl.href).replace(/</g, '\\u003c');
    const parsedTarget = new URL(entryUrl.href);
    const trustedOrigin = JSON.stringify(parsedTarget.origin);
    const siteBase = parsedTarget.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
    const iconBase=parsedTarget.origin+siteBase;
    const shellIcons=typeof window!=='undefined'&&window.CosmicShellIcons||{};
    let presetId='';
    try{presetId=localStorage.getItem('savedCloak')||'';}catch(_){}
    const initialIcon=(Object.hasOwn(shellIcons,presetId)?shellIcons[presetId]:shellIcons.default)||iconBase+'favicon.ico';
    const panicSrc = parsedTarget.origin + siteBase + 'scripts/cosmic-panic.js?v=panic-v1';
    const calculusSrc = parsedTarget.origin + siteBase + 'scripts/calculus-learning.js?v=3';
    const dashboardHref = JSON.stringify(parsedTarget.origin + siteBase + 'pages/lessons/lessons.html');
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic</title><link id="cosmic-entry-shell-cloak-icon" rel="shortcut icon" type="image/x-icon" href="' + initialIcon + '">' +
      '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#02070b}iframe{display:block;width:100%;height:100%;border:0;background:#02070b}#cosmic-shell-recovery{position:fixed;inset:0;display:grid;place-content:center;gap:12px;background:#02070b;color:#eefaff;text-align:center;font:500 16px system-ui}#cosmic-shell-recovery[hidden]{display:none}#cosmic-shell-recovery button{justify-self:center;padding:8px 14px;font:inherit}</style>' +
      '</head><body><iframe id="cosmic-entry-frame" allow="fullscreen; autoplay; gamepad"></iframe><section id="cosmic-shell-recovery" hidden><span role="status">The workspace is taking longer than expected.</span><button type="button">Retry workspace</button></section>' +
      '<script>(function(){var frame=document.getElementById("cosmic-entry-frame");if(typeof document.addEventListener==="function"){var blockKey=function(e){var k=String(e.key||"").toUpperCase(),c=String(e.code||"").toUpperCase(),cm=Boolean(e.ctrlKey||e.metaKey),sh=Boolean(e.shiftKey),al=Boolean(e.altKey);if(k==="F12"||c==="F12"||k==="F7"||c==="F7"||(cm&&sh&&"IJCKEMSPUA".indexOf(k)>=0)||(e.metaKey&&al&&"IJCUKS".indexOf(k)>=0)||(cm&&!al&&(k==="U"||k==="S"))){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;}};var blockCtx=function(e){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;};var blockRight=function(e){if(e.button===2)return blockCtx(e);};document.addEventListener("keydown",blockKey,true);document.addEventListener("keypress",blockKey,true);document.addEventListener("contextmenu",blockCtx,true);document.addEventListener("mousedown",blockRight,true);if(typeof window.addEventListener==="function"){window.addEventListener("keydown",blockKey,true);window.addEventListener("contextmenu",blockCtx,true);}}var trustedOrigin=' + trustedOrigin + ';var target=' + target + ';var dashboard=' + dashboardHref + ';var panicUrl=' + JSON.stringify(panicSrc) + ';var calcUrl=' + JSON.stringify(calculusSrc) + ';var iconSequence=0;var lastShellIconKey="";var readySent=false;var fallbackStarted=false;var loadTimer;var recovery=document.getElementById("cosmic-shell-recovery");function loadWorkspace(){if(recovery)recovery.hidden=true;frame.src=target;if(recovery&&typeof setTimeout==="function"){clearTimeout(loadTimer);loadTimer=setTimeout(function(){recovery.hidden=false;},8000);}}recovery?.querySelector("button")?.addEventListener("click",loadWorkspace);function notifyOpenerReady(){if(readySent)return;readySent=true;try{if(window.opener&&window.opener!==window&&!window.opener.closed){window.opener.postMessage({type:"cosmic-cloak-shell-ready"},trustedOrigin);}}catch(e){}}function injectFromFrame(){if(fallbackStarted)return;if(window.__COSMIC_PANIC__&&window.__COSMIC_DEVTOOLS_GUARD__)return;var fw=null;try{fw=frame&&frame.contentWindow;if(!fw||typeof fw.fetch!=="function")return;}catch(e){return;}fallbackStarted=true;if(!window.__COSMIC_PANIC__){fw.fetch(panicUrl,{credentials:"same-origin"}).then(function(r){return r.ok?r.text():"";}).then(function(code){if(!code||window.__COSMIC_PANIC__)return;var s=document.createElement("script");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(function(){});}if(!window.__COSMIC_DEVTOOLS_GUARD__){fw.fetch(calcUrl,{credentials:"same-origin"}).then(function(r){return r.ok?r.text():"";}).then(function(code){if(!code||window.__COSMIC_DEVTOOLS_GUARD__)return;var s=document.createElement("script");s.setAttribute("data-calculus-learning","");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(function(){});}}function applyShellIcon(href,fallback){var key=JSON.stringify([href,fallback]);if(key===lastShellIconKey)return;lastShellIconKey=key;var sequence=++iconSequence;var base=' + JSON.stringify(iconBase) + ';var icons=' + JSON.stringify(shellIcons) + ';var original=icons.default||base+"favicon.ico";var path=base+"imgs/tab-icons/";var next=original;var safeFallback=/^data:image\\/(?:png|svg\\+xml)[;,]/.test(fallback)?fallback:"";if(href.startsWith(path)){var name=href.slice(path.length);if(/^[a-z]{1,24}\\.png$/.test(name))next=icons[name.slice(0,-4)]||safeFallback||original;}else if(/^data:image\\/(?:png|svg\\+xml)[;,]/.test(href)){next=href;}var prior=document.getElementById("cosmic-entry-shell-cloak-icon");if(prior&&prior.dataset.cloakApplied===next){prior.onerror=function(){if(sequence===iconSequence&&safeFallback){prior.onerror=null;prior.removeAttribute("type");prior.href=safeFallback;}};return;}var icon=document.createElement("link");icon.id="cosmic-entry-shell-cloak-icon";icon.rel="shortcut icon";var candidate=next;if(next!==original&&next.startsWith("data:image/x-icon;base64,")){try{var png=atob(next.split(",")[1]).slice(22);if(png.charCodeAt(0)===137&&png.slice(1,4)==="PNG")candidate="data:image/png;base64,"+btoa(png);}catch(e){}}if(!candidate.startsWith("data:")||candidate.startsWith("data:image/x-icon;"))icon.type="image/x-icon";else if(candidate.startsWith("data:image/png;"))icon.type="image/png";icon.dataset.cloakApplied=next;icon.href=candidate;icon.onerror=function(){if(sequence===iconSequence&&safeFallback){icon.onerror=null;icon.removeAttribute("type");icon.href=safeFallback;}};if(prior)prior.remove();document.head.appendChild(icon);}function requestCloak(){try{if(frame&&frame.contentWindow)frame.contentWindow.postMessage({type:"cosmic-request-tab-cloak"},trustedOrigin);}catch(e){}}window.addEventListener("message",function(event){if(!frame||event.source!==frame.contentWindow||event.origin!==trustedOrigin)return;var data=event.data||{};if(data.type==="cosmic-dashboard"){frame.src=dashboard;return;}if(data.type!=="cosmic-tab-cloak")return;var enabled=data.enabled===true;document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic";if(!enabled){applyShellIcon("", "");return;}var href=String(data.icon||"");applyShellIcon(href,String(data.fallbackIcon||""));});frame.addEventListener("load",function(){try{if(frame.contentWindow.location.origin!==trustedOrigin)return;}catch(e){return;}if(loadTimer!==undefined)clearTimeout(loadTimer);if(recovery)recovery.hidden=true;requestCloak();injectFromFrame();if(typeof setTimeout==="function"){setTimeout(requestCloak,250);setTimeout(requestCloak,900);}});try{sessionStorage.setItem("cosmicCloakSessionV1","1");' + (direct?'sessionStorage.removeItem("cosmicPendingProtectedDestinationV1");':'') + (verifyInPopup?'sessionStorage.removeItem("cosmicGamesAccessGrantedV1");':'') + '}catch(e){}loadWorkspace();notifyOpenerReady();})();</scr' + 'ipt>' +
      '<script>(function(){function done(el,st){try{if(el)el.setAttribute("data-shell-status",st);}catch(e){}}function loadShellScript(src,attr){var s=document.createElement("script");s.src=src;s.async=false;s.setAttribute("data-shell-status","pending");s.onload=function(){done(s,"load");};s.onerror=function(){done(s,"error");};if(attr)s.setAttribute(attr,"");(document.body||document.head||document.documentElement).appendChild(s);}function bootShellScripts(){loadShellScript(' + JSON.stringify(panicSrc) + ');loadShellScript(' + JSON.stringify(calculusSrc) + ',"data-calculus-learning");}bootShellScripts();})();</scr' + 'ipt>' +
      '</body></html>';
  }

  // Entry normally reopens itself in the shell, then consumes the pending
  // destination. These surfaces already have their own Entry handoff. After
  // a verified login, start their first document in the shell instead.
  function fastEntryDestination(current) {
    if (window.__COSMIC_ACCOUNT_AUTHENTICATED__ !== true) return null;
    const base = current.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
    if (![base+'pages/lessons/lessons',base+'pages/lessons/lessons.html'].includes(current.pathname)) return null;
    if (current.searchParams.get('cosmicPlatformTour')==='1' || current.searchParams.get('cosmicResumePlatformTour')==='1') return null;
    const home = new URL(base, current.origin);
    try {
      const pending = sessionStorage.getItem(PENDING_DESTINATION_KEY);
      if (!pending) return home;
      const url = new URL(pending);
      if (url.origin !== current.origin || url.username || url.password ||
          [base+'pages/lessons/lessons',base+'pages/lessons/lessons.html'].includes(url.pathname)) return home;
      const fastPaths=[base,base+'index.html',base+'offline-packs',base+'offline-packs.html',base+'cosmic-studio',base+'cosmic-studio.html'];
      return fastPaths.includes(url.pathname) ? url : null;
    } catch (_) { return home; }
  }
  let activePopup = null;
  function openCloaked(type, verifyInPopup = false) {
    // The account/Entry flow can replace the URL after this script loads.
    const currentUrl = new URL(location.href);
    const direct = fastEntryDestination(currentUrl);
    const entryUrl = direct || currentUrl;
    const mode = type === 'blob' ? 'blob' : 'blank';
    if (!direct) {
      entryUrl.searchParams.set('cosmicCloakShell', '1');
      entryUrl.searchParams.set('cosmicCloakMode', mode);
    }
    let popup = null;
    try {
      const reserved=reservedPopup;
      reservedPopup=null;
      popup=reserved&&!reserved.closed?reserved:null;
      if (popup) {
        // The initial popup snapshot predates successful sign-in. Transfer
        // only the exact Entry handoff keys after start() verified both gates.
        for(const key of ['cosmicGamesUnlocked','cosmicGamesAccessGrantedV1','cosmicPendingProtectedDestinationV1']) {
          try {
            const value=sessionStorage.getItem(key);
            if(value===null)popup.sessionStorage.removeItem(key);
            else popup.sessionStorage.setItem(key,value);
          } catch (_) {}
        }
      }
      if (mode === 'blank') {
        if(!popup)popup = window.open('about:blank', '_blank');
        if (!popup || popup.closed) throw new Error('popup-blocked');
        mountBlankCloakShell(popup, shellHtml(entryUrl, !!direct, verifyInPopup));
        if (popup.closed || (typeof popup.document?.getElementById === 'function' && !popup.document.getElementById('cosmic-entry-frame'))) {
          throw new Error('shell-write-failed');
        }
      } else {
        const blobUrl = URL.createObjectURL(new Blob([shellHtml(entryUrl, !!direct, verifyInPopup)], {type:'text/html'}));
        if(popup)popup.location.replace(blobUrl);
        else popup = window.open(blobUrl, '_blank');
        if (!popup || popup.closed) {
          URL.revokeObjectURL(blobUrl);
          throw new Error('popup-blocked');
        }
        if (typeof setTimeout === 'function') setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
      }
      activePopup = popup;
      window.__COSMIC_ENTRY_CLOAK_LAUNCHED__ = true;
      try { document.getElementById('cosmic-auto-cloak-status')?.remove?.(); } catch (_) {}
      // Wait for the new shell itself to run and start its frame navigation.
      // Its recovery UI owns slow or failed frame loads after the handoff.
      // In particular, do not unload the opener before a Blob shell commits.
      let openerRedirected = false;
      let fallbackTimer = null;
      let closePoll = null;
      const cleanupHandshake = () => {
        if (typeof window.removeEventListener === 'function') {
          window.removeEventListener('message', onShellReady);
        }
        if (fallbackTimer !== null && typeof clearTimeout === 'function') {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (closePoll !== null && typeof clearInterval === 'function') {
          clearInterval(closePoll);
          closePoll = null;
        }
      };
      const redirectOpener = () => {
        if (openerRedirected) return;
        openerRedirected = true;
        cleanupHandshake();
        // Only the original tab navigates. Do not pass the Entry URL or its
        // query to Google, and leave Limit Lab publicly available for Blob.
        if(mode==='blank'){location.replace('https://www.google.com/');return;}
        const studyOrigin = currentUrl.hostname.endsWith('.github.io')
          ? 'https://cosmicv2.v75ultimate.workers.dev' : currentUrl.origin;
        location.replace(new URL('/limit-lab/', studyOrigin).href);
      };
      const retryLaunch = (message) => {
        cleanupHandshake();
        try { popup.close(); } catch (_) {}
        activePopup = null;
        window.__COSMIC_ENTRY_CLOAK_LAUNCHED__ = false;
        showStatus(mode, message, verifyInPopup);
      };
      const onShellReady = (event) => {
        if (!event || event.source !== popup) return;
        if (event.origin !== location.origin && event.origin !== 'null') return;
        if (event.data?.type !== 'cosmic-cloak-shell-ready') return;
        redirectOpener();
      };
      if (typeof setTimeout !== 'function' || typeof window.addEventListener !== 'function') {
        retryLaunch('The cloaked tab could not confirm it was ready. Try again to continue.');
      } else {
        window.addEventListener('message', onShellReady);
        // Don't discard Entry or the return destination if the new tab never
        // committed. Keep the original tab covered and let the user retry.
        fallbackTimer = setTimeout(() => retryLaunch('The cloaked tab did not finish opening. Try again to continue.'), 12000);
        if (typeof setInterval === 'function') {
          closePoll = setInterval(() => {
            try {
              if (popup.closed) retryLaunch('The cloaked tab closed before it was ready. Open it again to continue.');
            } catch (_) {}
          }, 100);
        }
      }
      return true;
    } catch (_) {
      try { popup?.close(); } catch (_) {}
      return false;
    }
  }

  function showStatus(mode, message, verifyInPopup = false) {
    document.getElementById('cosmic-auto-cloak-status')?.remove();
    const note = document.createElement('section');
    note.id = 'cosmic-auto-cloak-status';
    note.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:grid;place-content:center;gap:14px;padding:24px;background:#07121d;color:#eefaff;text-align:center;font:600 16px/1.5 system-ui,sans-serif';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = message;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Open Cosmic';
    button.style.cssText = 'justify-self:center;padding:10px 18px;border:1px solid #2dccff;border-radius:8px;background:#2dccff;color:#07121d;font:inherit;cursor:pointer';
    button.onclick = () => {
      if (activePopup && !activePopup.closed) { activePopup.focus(); return; }
      if (!openCloaked(mode, verifyInPopup)) status.textContent = 'Your browser blocked the cloaked tab. Allow pop-ups for Cosmic, then try again.';
    };
    note.append(status, button);
    document.body.appendChild(note);
    button.focus();
  }

  function startSignedHome() {
    // A signed Home response may open a shell before Cloud verification, but
    // grants nothing: the framed Home runs both of the normal access checks.
    if (window.top !== window.self || !document.body || window.__COSMIC_HOME_ENTRY_VERIFIED__ !== true ||
        document.documentElement?.dataset?.cosmicCachedOffline === '1' || navigator.onLine === false) return false;
    if (!/^\/(?:index\.html)?$/.test(location.pathname)) return false;
    try { if (sessionStorage.getItem('cosmicWarpRequireAdminV1') === '1') return false; } catch (_) { return false; }
    const saved = read('cosmicCloudAccountV1');
    const name = String(saved?.username || '').normalize('NFC').trim().toLowerCase();
    if (!name || !String(saved?.account_token || saved?.accountToken || '').trim()) return false;
    const ownerPreference = name==='thedevilangel' ? read(OWNER_PREF_KEY) : null;
    // Only a verified owner can opt out. If they may have opted out, leave
    // the decision to the existing verified-account event handler.
    if (ownerPreference?.enabled === false) return false;
    const pref = ownerPreference || read(PREF_KEY);
    return launch(pref?.enabled === true && pref.type === 'blob' ? 'blob' : 'blank', true);
  }

  function start() {
    if (window.top !== window.self || !document.body || document.documentElement?.dataset?.cosmicCachedOffline === '1' || navigator.onLine === false) return false;
    let entered = false;
    try {
      entered = sessionStorage.getItem('cosmicGamesUnlocked') === '1' &&
        sessionStorage.getItem('cosmicGamesAccessGrantedV1') === '1';
    } catch (_) {}
    if (!entered || (window.__COSMIC_ACCOUNT_AUTHENTICATED__ !== true && window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ !== true)) return false;
    const pref = getPreference();
    if (!pref.enabled) { releaseReservation(); return false; }
    return launch(pref.type);
  }

  function launch(mode, verifyInPopup = false) {
    if (window.__COSMIC_ENTRY_CLOAK_HANDLED__) return true;
    window.__COSMIC_ENTRY_CLOAK_HANDLED__ = true;
    // A successful sign-in can finish after browser activation expires. In
    // that case there is one retry button, not a picker or an uncloaked path.
    if (!openCloaked(mode, verifyInPopup)) showStatus(mode, 'Your browser blocked the cloaked tab. Select Open Cosmic to continue.', verifyInPopup);
    return true;
  }

  // Games Entry calls start itself before revealing games or consuming a
  // pending return URL. The dashboard shells use the same gate before reveal.
  if (/^\/(?:cosmic\/)?(?:index\.html|offline-packs(?:\.html)?)?$/i.test(location.pathname)) {
    window.addEventListener('cosmic-account-authenticated', start);
    window.addEventListener('cosmic-account-verification-pending', start);
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted && window.__COSMIC_ENTRY_CLOAK_HANDLED__) {
      showStatus(getPreference().type, 'Open your cloaked tab to continue.');
    }
  });
})();
