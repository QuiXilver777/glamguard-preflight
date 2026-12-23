GAS_LIMIT = 21_000  # GG001

def send(w3, tx):
    tx["gas"] = 21_000  # GG001
    est = w3.eth.estimate_gas(tx)  # GG008
    return est
