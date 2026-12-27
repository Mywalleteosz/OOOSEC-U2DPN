import os
import importlib


def load_plugins(dp):

    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "plugins")

    for file in os.listdir(folder):

        if file.endswith(".py") and file != "__init__.py":

            name = file[:-3]

            module = importlib.import_module(
                f"plugins.{name}"
            )

            if hasattr(module, "router"):

                dp.include_router(
                    module.router
                )

                print(
                    f"✅ Loaded plugin: {name}"
                )
